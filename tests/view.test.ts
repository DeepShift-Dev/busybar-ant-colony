// The colony's wider ground, a screen at a time (src/view.ts, src/walk.ts, src/ants.ts, src/picture.ts): a grown
// colony spreads along and down, each screen's picture is the display's size, the ants stay on the screen in view
// and come and go over its edges, and the deep level has no sky. Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { antLayer, newCrowd, populate, update } from "../src/ants.ts";
import { type Colony, DAY_MIN, catchUp, decode, encode, newColony } from "../src/colony.ts";
import { H, HOME, LEVELS, SCREENS, VIEW_H, VIEW_W, W, xOf, yOf } from "../src/nest.ts";
import { LOOKS, picture } from "../src/picture.ts";
import { randomOf } from "../src/random.ts";
import { HOME_VIEW, across, local, setView, shows, viewName } from "../src/view.ts";
import { groundOf } from "../src/walk.ts";
import { moundBase } from "../src/mound.ts";

const START = Date.UTC(2026, 10, 1);

/** A colony grown `days` days in daily visits, saved and read back each day as the app does. */
function grown(days: number, seed: number): Colony {
  let colony = newColony(seed, START);
  for (let d = 1; d <= days; d += 1) {
    catchUp(colony, START + d * DAY_MIN * 60000, 1);
    colony = decode(encode(colony)) ?? colony;
  }
  return colony;
}

/** The screens (along, level) with any floor on them. */
function dugScreens(colony: Colony): Set<string> {
  const screens = new Set<string>();
  for (let i = 0; i < W * H; i += 1) if (colony.nest.walk.has(i)) screens.add(`${Math.floor(xOf(i) / VIEW_W)},${Math.floor(yOf(i) / VIEW_H)}`);
  return screens;
}

const old = grown(150, 3);

test("a colony starts on its home screen and, grown, spreads along the ground and down to the deep level", () => {
  const young = grown(10, 3);
  assert.deepEqual([...dugScreens(young)], [`${HOME},0`], "a young colony is on its home screen's top level");
  const screens = dugScreens(old);
  assert.ok(screens.size >= 4, `five months on it has reached ${[...screens].join(" ")}`);
  assert.ok([...screens].some((s) => s.endsWith(",1")), "and dug down to the deep level");
  assert.ok([...screens].some((s) => !s.startsWith(`${HOME},`)), "and along to another screen");
});

test("every screen's picture is the display's size; the top level leaves the sky clear but for the hills' base, the deep level has none", () => {
  for (let level = 0; level < LEVELS; level += 1) {
    for (let screen = 0; screen < SCREENS; screen += 1) {
      setView({ screen, level });
      const lines = picture(old, LOOKS.sand).split("\n");
      const colors = Number(lines[1].split(" ")[2]);
      const rows = lines.slice(2 + colors);
      assert.equal(lines[1].split(" ").slice(0, 2).join("x"), `${VIEW_W}x${VIEW_H}`);
      assert.ok(colors <= 32, `${viewName({ screen, level })}: ${colors} colors, the BUSY Bar draws at most 32`);
      assert.equal(rows.length, VIEW_H);
      const clear = rows.map((r) => r.split("").filter((c) => c === ".").length);
      if (level === 0) {
        // The two rows of sky are clear except where a hill's base stands (mound.ts); soil below the topsoil.
        const base = new Set(moundBase(old, screen).map(([x, y]) => `${x - screen * VIEW_W},${y}`));
        for (let y = 0; y < 2; y += 1) for (let x = 0; x < VIEW_W; x += 1) assert.equal(rows[y][x] === ".", !base.has(`${x},${y}`), `screen ${screen + 1}: ${x},${y}`);
        assert.ok(clear.slice(4).every((n) => n === 0), `screen ${screen + 1}: soil below`);
      } else assert.ok(clear.every((n) => n === 0), `screen ${screen + 1} deep: no sky`);
    }
  }
  setView(HOME_VIEW);
});

test("the ants on the move are on the screen in view, and the ant layer is the display's size", () => {
  const rand = randomOf({ state: 4 });
  for (const v of [HOME_VIEW, { screen: HOME, level: 1 }, { screen: 0, level: 0 }]) {
    setView(v);
    const crowd = newCrowd();
    populate(old, crowd, START, rand);
    let now = START;
    for (let k = 0; k < 400; k += 1) {
      now += 100;
      update(old, crowd, now, rand, false);
      for (const ant of crowd.ants) for (const c of ant.trail) assert.ok(local(c) >= 0, `${viewName(v)}: ant ${ant.id} at ${xOf(c)},${yOf(c)} is in view`);
    }
    const layer = antLayer(crowd, LOOKS.sand, -1).split("\n");
    assert.equal(layer[1].split(" ").slice(0, 2).join("x"), `${VIEW_W}x${VIEW_H}`);
  }
  setView(HOME_VIEW);
});

test("ants go out of sight over the screen's edges and others come in, so a busy screen stays busy", () => {
  const rand = randomOf({ state: 8 });
  setView(HOME_VIEW);
  const g = groundOf(old);
  assert.ok(g.exits.length > 2, "the home screen of a grown colony has tunnels running off it");
  for (const c of g.exits) assert.ok(shows(xOf(c), yOf(c)), "every exit is on the screen");
  const crowd = newCrowd();
  populate(old, crowd, START, rand);
  let left = 0;
  let now = START;
  const ids = new Set(crowd.ants.map((a) => a.id));
  for (let k = 0; k < 6000; k += 1) {
    now += 100;
    update(old, crowd, now, rand, false);
    for (const e of crowd.exited) {
      left += 1;
      assert.ok(g.exits.includes(e.cell), "an ant leaves only by an edge");
    }
    for (const a of crowd.ants) ids.add(a.id);
  }
  assert.ok(left > 0, "some ants went off to another screen");
  assert.ok(ids.size > left, "and others came in or got up");
  assert.ok(crowd.ants.length >= 3, "the screen still has ants on the move");
});

test("a screen not dug yet has no ants of its own", () => {
  const young = grown(10, 3);
  const rand = randomOf({ state: 2 });
  setView({ screen: 3, level: 1 });
  const crowd = newCrowd();
  populate(young, crowd, START, rand);
  for (let k = 0; k < 200; k += 1) update(young, crowd, START + k * 100, rand, false);
  assert.equal(crowd.ants.length, 0);
  setView(HOME_VIEW);
});

test("a view off the ground is brought back onto it, and the back display says where this is", () => {
  setView({ screen: 9, level: -2 });
  assert.equal(viewName(), `Screen ${SCREENS} of ${SCREENS}, above ground`, "nothing above the hill, nothing past the last screen");
  setView({ screen: 9, level: 0 });
  assert.equal(viewName(), `Screen ${SCREENS} of ${SCREENS}, top level`);
  setView({ screen: 1, level: 1 });
  assert.equal(viewName(), "Screen 2 of 4, deep level");
  assert.equal(local(W * VIEW_H + VIEW_W), 0, "the deep level's top left cell is the screen's first");
  setView(HOME_VIEW);
});

test("an ant followed over the screen's edge is followed onto the screen it walks into, just across the edge", () => {
  const floor = (cells: number[]) => (i: number) => cells.includes(i);
  setView(HOME_VIEW);
  const x0 = HOME * VIEW_W;
  // A tunnel at row 9 running off the left side, and one off the right side.
  const leftEdge = 9 * W + x0;
  assert.deepEqual(across(leftEdge, floor([leftEdge - 1])), { view: { screen: HOME - 1, level: 0 }, entry: leftEdge - 1 });
  const rightEdge = 9 * W + x0 + VIEW_W - 1;
  assert.deepEqual(across(rightEdge, floor([rightEdge + 1])), { view: { screen: HOME + 1, level: 0 }, entry: rightEdge + 1 });
  // A shaft across the bottom row goes down to the deep level, and from the deep level's top row back up.
  const bottom = (VIEW_H - 1) * W + x0 + 30;
  assert.deepEqual(across(bottom, floor([bottom + W])), { view: { screen: HOME, level: 1 }, entry: bottom + W });
  setView({ screen: HOME, level: 1 });
  const topRow = VIEW_H * W + x0 + 30;
  assert.deepEqual(across(topRow, floor([topRow - W])), { view: { screen: HOME, level: 0 }, entry: topRow - W });
  // Not an edge, or nothing across it: no way off.
  assert.equal(across(topRow + 5 * W, floor([])), null);
  assert.equal(across(topRow, floor([])), null);
  setView({ screen: 0, level: 0 });
  assert.equal(across(9 * W, floor([])), null, "the ground's own end leads nowhere");
  setView(HOME_VIEW);
});
