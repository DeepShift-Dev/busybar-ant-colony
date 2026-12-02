// Above ground (src/hill.ts): the hill round each entrance grows with the soil carried up, slowly, to at most most
// of the screen; its picture is the display's size in at most 32 colours, leaves the sky's strip clear where no hill
// stands (the animation and its grass show there), and the ants on it stand on its surface. The wheel's levels job
// reaches it, and the back display names it. Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { type Colony, DAY_MIN, catchUp, newColony } from "../src/colony.ts";
import { HIGHEST, HOME_VIEW, setView, view, viewName } from "../src/view.ts";
import { GROUND_ROW, SKY_STRIP_Y, TALLEST, hillAnts, hillHeight, hillPicture, hillsOf, surface } from "../src/hill.ts";
import { MAP_W, mapPicture } from "../src/map.ts";
import { GRASS, HOME, VIEW_H, VIEW_W, at } from "../src/nest.ts";
import { LOOKS, picture } from "../src/picture.ts";
import { BASE_ROWS, moundBase } from "../src/mound.ts";
import { groundOf } from "../src/walk.ts";

const START = Date.UTC(2026, 10, 1);

function grown(days: number, seed: number): Colony {
  const colony = newColony(seed, START);
  for (let d = 1; d <= days; d += 1) catchUp(colony, START + d * DAY_MIN * 60000, 1);
  return colony;
}

const young = grown(3, 3);
const old = grown(120, 3);

/** Rows of an XPM2 text, and its colour count. */
function rowsOf(text: string): { rows: string[]; colors: number; size: string } {
  const lines = text.split("\n");
  const [w, h, colors] = lines[1].split(" ").map(Number);
  return { rows: lines.slice(2 + colors), colors, size: `${w}x${h}` };
}

test("a hill grows with the soil carried up, quickly at first, then slowly, and never past the tallest", () => {
  assert.equal(hillHeight(0), 0);
  assert.ok(hillHeight(30) <= 3, "a new colony's hill is small");
  for (let soil = 1; soil < 2000; soil += 7) assert.ok(hillHeight(soil + 7) >= hillHeight(soil), "it never shrinks as soil is added");
  assert.equal(hillHeight(100000), TALLEST);
  const youngest = Math.max(...hillsOf(young, HOME).map((h) => h.height));
  const oldest = Math.max(...hillsOf(old, HOME).map((h) => h.height));
  assert.ok(youngest >= 1 && youngest <= 4, `three days in: ${youngest} rows`);
  assert.ok(oldest > youngest + 4, `four months in: ${oldest} rows`);
  // In the time-lapse the hill is as it was that day: small at the start.
  assert.ok(Math.max(...hillsOf(old, HOME, 2).map((h) => h.height)) < oldest);
});

test("a screen with no entrance has no hill; the surface is highest at a hill's top", () => {
  const screens = [0, 1, 2, 3].filter((s) => hillsOf(young, s).length === 0);
  assert.ok(screens.length >= 3, "a young colony has hills on its home screen only");
  const tops = surface([{ x: 30, height: 6 }]);
  assert.equal(Math.max(...tops), 6);
  assert.equal(tops[30], 6);
  assert.ok(tops[20] < tops[26] && tops[40] < tops[34], "it slopes down on both sides");
  assert.equal(tops[0], 0);
});

test("the hill's picture fills the display in at most 32 colours and leaves the sky's strip clear where no hill stands", () => {
  for (const sky of ["dawn", "day", "dusk", "night"] as const) {
    for (let screen = 0; screen < 4; screen += 1) {
      const { rows, colors, size } = rowsOf(hillPicture(old, LOOKS.sand, sky, screen));
      assert.equal(size, `${VIEW_W}x${VIEW_H}`);
      assert.ok(colors <= 32);
      const tops = surface(hillsOf(old, screen));
      for (let x = 0; x < VIEW_W; x += 1) {
        assert.notEqual(rows[0][x], ".", "the sky above the strip is painted");
        if (tops[x] === 0) for (let y = SKY_STRIP_Y; y <= GROUND_ROW; y += 1) assert.equal(rows[y][x], ".", `strip clear at ${x},${y}`);
        else assert.notEqual(rows[GROUND_ROW - tops[x]][x], ".", `the hill at ${x}`);
        assert.notEqual(rows[VIEW_H - 1][x], ".", "the soil under the grass is painted");
      }
    }
  }
});

test("the ants on the hill stand on its surface, and move as time goes on", () => {
  const tops = surface(hillsOf(old, HOME));
  const at = (now: number): string[] => rowsOf(hillAnts(old, LOOKS.sand, HOME, now)).rows;
  let moved = false;
  const first = at(0).join("");
  for (const now of [0, 4000, 9000, 15000]) {
    const rows = at(now);
    if (rows.join("") !== first) moved = true;
    for (let y = 0; y < VIEW_H; y += 1) {
      for (let x = 0; x < VIEW_W; x += 1) {
        if (rows[y][x] === ".") continue;
        // An ant's two cells, or the crumb over its head, sit at most two rows above the ground at its column or the next.
        const ground = GROUND_ROW - Math.max(tops[x], tops[Math.max(0, x - 1)], tops[Math.min(VIEW_W - 1, x + 1)]);
        assert.ok(y < GROUND_ROW + 1 && y >= ground - 3, `an ant at ${x},${y} floats or sinks (ground ${ground})`);
      }
    }
  }
  assert.ok(moved, "the ants walk");
  // No hill, no ants.
  const bare = [0, 1, 2, 3].find((s) => hillsOf(young, s).length === 0) ?? 0;
  assert.equal(rowsOf(hillAnts(young, LOOKS.sand, bare, 0)).rows.join("").replace(/\./g, ""), "");
});

test("the levels job goes up to the hill, which the back display and the map name", () => {
  assert.equal(HIGHEST, -1);
  setView({ screen: 2, level: -1 });
  assert.deepEqual(view(), { screen: 2, level: -1 });
  assert.equal(viewName(), "Screen 3 of 4, above ground");
  setView({ screen: 2, level: -5 });
  assert.equal(view().level, -1, "nothing above the hill");
  // The map lights the screen's stretch of the surface line only.
  const rows = mapPicture(old, { screen: 1, level: -1 }).split("\n").slice(2 + 6);
  const lit = (r: string): number => r.split("").filter((c) => c === c.toUpperCase() && c !== ".").length;
  assert.equal(lit(rows[0]), MAP_W / 4);
  assert.ok(rows.slice(1).every((r) => lit(r) === 0));
  setView(HOME_VIEW);
});

test("food dropped on a top screen's grass lies on its hill screen too, on the ground where it is", () => {
  const screen = HOME;
  const tops = surface(hillsOf(old, screen));
  const x = [...Array(VIEW_W - 4).keys()].find((k) => tops[k] === 0 && tops[k + 1] === 0 && tops[k + 2] === 0) ?? 0;
  const crumb = { x: screen * VIEW_W + x, bites: 4, kind: 2, fall: 0 };
  const lines = hillPicture(old, LOOKS.sand, "day", screen, undefined, [crumb]).split("\n");
  const count = Number(lines[1].split(" ")[2]);
  const colors = new Map(lines.slice(2, 2 + count).map((line) => [line[0], line.slice(4)] as [string, string]));
  const rows = lines.slice(2 + count);
  assert.equal(colors.get(rows[GROUND_ROW][x]), "#B8203E", "a berry on the ground line");
  assert.notEqual(colors.get(rows[GROUND_ROW - 1][x + 1]), undefined, "lit on top");
  // Food still falling, or eaten, is not shown.
  const none = hillPicture(old, LOOKS.sand, "day", screen, undefined, [{ ...crumb, fall: 3 }]).split("\n").slice(2 + count);
  assert.equal(none[GROUND_ROW][x], ".");
});

test("the top level shows the hill's base, cell for cell as above ground, and ants and food keep to the top of it", () => {
  for (const look of [LOOKS.sand, LOOKS.earth]) {
    for (let screen = 0; screen < 4; screen += 1) {
      const tops = surface(hillsOf(old, screen));
      if (tops.every((t) => t === 0)) continue;
      const read = (text: string): { rows: string[]; colors: Map<string, string> } => {
        const lines = text.split("\n");
        const n = Number(lines[1].split(" ")[2]);
        return { rows: lines.slice(2 + n), colors: new Map(lines.slice(2, 2 + n).map((l) => [l[0], l.slice(4)] as [string, string])) };
      };
      const hill = read(hillPicture(old, look, "day", screen));
      setView({ screen, level: 0 });
      const top = read(picture(old, look));
      setView(HOME_VIEW);
      // Row 14 - k above ground is row 2 - k of the top level: the same colour wherever the hill stands.
      let cells = 0;
      for (let k = 0; k < BASE_ROWS; k += 1) {
        for (let x = 0; x < VIEW_W; x += 1) {
          if (tops[x] < k || tops[x] === 0) continue;
          const above = hill.colors.get(hill.rows[GROUND_ROW - k][x]);
          const below = top.colors.get(top.rows[GRASS - k][x]);
          assert.equal(below, above, `screen ${screen + 1}, ${x}, ${k} rows up`);
          cells += 1;
        }
      }
      assert.ok(cells > 0);
    }
  }
  // Ants on the grass walk over the base, and dropped food never lands on it (walk.ts uses the same cells).
  setView({ screen: HOME, level: 0 });
  const g = groundOf(old);
  for (const [x, y] of moundBase(old, HOME)) assert.ok(g.heaps.has(at(x, y)), `${x},${y} is walked over`);
  setView(HOME_VIEW);
});
