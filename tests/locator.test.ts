// The locator (src/map.ts, src/front.ts; asked for in a play-test in place of "TOP 2 OF 4"): a small map of the four
// screens and three rows that shows in the top right corner for a moment when the view moves, the screen in view
// white, the screens the nest has reached lighter, a line of grass under the row above ground. Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { type Colony, DAY_MIN, catchUp, newColony } from "../src/colony.ts";
import { type FrontView, frontOf } from "../src/front.ts";
import { LOCATOR_H, LOCATOR_W, locatorPicture, viewDug } from "../src/map.ts";
import { HOME, VIEW_W } from "../src/nest.ts";

const START = Date.UTC(2026, 10, 1);

function grown(days: number, seed: number): Colony {
  const colony = newColony(seed, START);
  for (let d = 1; d <= days; d += 1) catchUp(colony, START + d * DAY_MIN * 60000, 1);
  return colony;
}

/** The locator's rows, and the colour of each letter. */
function read(data: string): { rows: string[]; colors: Map<string, string> } {
  const lines = data.split("\n");
  const [w, h, n] = lines[1].split(" ").map(Number);
  assert.deepEqual([w, h], [LOCATOR_W, LOCATOR_H]);
  const colors = new Map(lines.slice(2, 2 + n).map((line) => [line[0], line.slice(4)] as [string, string]));
  return { rows: lines.slice(2 + n), colors };
}

/** The colour of a screen's cell: column `screen`, row 0 above ground, 1 the top level, 2 the deep level. */
const cell = (rows: string[], colors: Map<string, string>, screen: number, row: number): string => colors.get(rows[1 + row * 3][1 + screen * 5]) ?? "";

test("the screen in view is white, the others are not, wherever the view is", () => {
  const colony = grown(40, 3);
  for (let level = -1; level <= 1; level += 1) {
    for (let screen = 0; screen < 4; screen += 1) {
      const { rows, colors } = read(locatorPicture(colony, { screen, level }));
      for (let s = 0; s < 4; s += 1) {
        for (let r = 0; r < 3; r += 1) {
          const white = cell(rows, colors, s, r) === "#FFFFFF";
          assert.equal(white, s === screen && r === level + 1, `view ${screen},${level}: cell ${s},${r}`);
        }
      }
      // The frame round it is black, and a line of grass lies under the row above ground.
      assert.ok(rows[0].split("").every((c) => colors.get(c) === "#000000"));
      assert.ok(rows[LOCATOR_H - 1].split("").every((c) => colors.get(c) === "#000000"));
      assert.equal(colors.get(rows[3][10]), "#3C8A30");
    }
  }
});

test("the screens the nest has reached are lighter than the rest; while days play, none is shown as reached", () => {
  const colony = grown(40, 3);
  const { rows, colors } = read(locatorPicture(colony, { screen: 0, level: -1 }));
  const shades = new Set<string>();
  for (let level = 0; level < 2; level += 1) {
    for (let screen = 0; screen < 4; screen += 1) {
      const color = cell(rows, colors, screen, level + 1);
      shades.add(`${viewDug(colony, { screen, level })}:${color}`);
    }
  }
  assert.ok(viewDug(colony, { screen: HOME, level: 0 }), "the home screen is reached");
  // One colour for each level and state: reached and not reached never share one.
  const byColor = new Map<string, string>();
  for (const s of shades) {
    const [state, color] = s.split(":");
    assert.ok(!byColor.has(color) || byColor.get(color) === state, `${color} means both`);
    byColor.set(color, state);
  }
  const past = read(locatorPicture(colony, { screen: 0, level: -1 }, true));
  assert.notEqual(cell(past.rows, past.colors, HOME, 1), cell(rows, colors, HOME, 1), "the home screen is not shown as reached in the past");
});

test("the front display shows the locator in the top right corner, over the scene and under the dimmer, instead of words", () => {
  const colony = grown(10, 3);
  const element = { id: "x", type: "rectangle" } as never;
  const base: FrontView = { sky: element, hill: false, nest: element, ants: null, light: 40, day: null, toast: "", locator: locatorPicture(colony, { screen: 1, level: 0 }), hintCard: null, asking: false, starting: false, clouds: 0, rain: null, nudge: 0, spot: null };
  const elements = frontOf(base);
  const locator = elements.find((e) => e.id === "locator");
  assert.ok(locator !== undefined);
  assert.deepEqual([locator.x, locator.y], [VIEW_W - LOCATOR_W, 0]);
  const dimmer = elements.find((e) => e.id === "dimmer");
  assert.ok((dimmer?.z_index ?? 0) > (locator.z_index ?? 0), "the dimmer dims it too");
  // Words answering a control take the corner instead.
  assert.equal(frontOf({ ...base, toast: "NO ROOM" }).find((e) => e.id === "locator"), undefined);
});

test("while a new colony is founded its card covers the scene, over the card that asked", () => {
  const colony = grown(10, 3);
  const element = { id: "x", type: "rectangle" } as never;
  const base: FrontView = { sky: element, hill: false, nest: element, ants: null, light: 100, day: null, toast: "", locator: null, hintCard: null, asking: true, starting: true, clouds: 0, rain: null, nudge: 0, spot: null };
  const texts = frontOf(base).filter((e) => e.type === "text").map((e) => String((e as { text: string }).text)).join(" ");
  assert.match(texts, /New colony/);
  assert.match(texts, /digging in/);
  assert.doesNotMatch(texts, /yes/, "the asking card is gone");
  void colony;
});
