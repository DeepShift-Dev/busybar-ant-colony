// The back display (src/back.ts): its chart covers the colony's whole life, so the time-lapse's day is always marked;
// the live view has a map of the ground with the screen in view lit (src/map.ts). Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { awayNote, backOf, chartColumns, helpOf, storyOf } from "../src/back.ts";
import { type Colony, DAY_MIN, MAX_CATCH_UP_DAYS, MAX_RECORDS, catchUp, newColony } from "../src/colony.ts";
import { MAP_H, MAP_W, mapPicture, viewDug } from "../src/map.ts";
import { WHEEL_JOBS } from "../src/follow.ts";
import { HOME_VIEW, viewName } from "../src/view.ts";

/** How wide a text comes out in the bar's `small` font, from busy-lib's own table of advances. */
function smallWidth(text: string): number {
  const raw = JSON.parse(readFileSync(new URL("../node_modules/@busy-app/busy-lib/dist/Utils/font/maps/small.json", import.meta.url), "utf8")).fonts.small;
  const table: [number, number, number][] = [];
  let prev = raw.firstCode;
  for (let i = 0; i < raw.runs.length; i += 5) {
    const first = prev + raw.runs[i];
    const last = first + raw.runs[i + 1];
    table.push([first, last, raw.runs[i + 2]]);
    prev = last;
  }
  let w = 0;
  for (const ch of text) w += table.find(([a, b]) => a <= ch.charCodeAt(0) && ch.charCodeAt(0) <= b)?.[2] ?? raw.fallback[0];
  return w - 1;
}

/** A colony grown `days` days, in steps the catch-up allows. */
function grown(days: number, seed = 22): Colony {
  const end = Date.UTC(2026, 10, 26);
  const colony = newColony(seed, end - days * DAY_MIN * 60000);
  const step = MAX_CATCH_UP_DAYS * DAY_MIN * 60000;
  for (let t = end - (days - MAX_CATCH_UP_DAYS) * DAY_MIN * 60000; t < end; t += step) catchUp(colony, t, 1);
  catchUp(colony, end, 1);
  return colony;
}

const situation = { lapseIndex: null, catchingUp: null, followed: -1, ant: undefined, note: "", asking: false, tips: false, job: "across", following: false, place: "Screen 2 of 4, top level", map: "" } as const;

test("an old colony's chart runs from day 1 to today: its growth shows, and any day of the time-lapse is marked", () => {
  const colony = grown(541);
  assert.equal(colony.days.length, MAX_RECORDS, `a long life is thinned to ${MAX_RECORDS} records`);
  const { heights, marked } = chartColumns(colony.days, -1);
  assert.equal(heights.length, 140);
  assert.ok(heights.every((h) => h > 0), "every column has a day");
  assert.ok(heights[0] < heights[139], "the first days had fewer ants than today");
  assert.ok(!marked.includes(true));
  for (const index of [0, 30, 60, colony.days.length - 1]) {
    const day = colony.days[index].day;
    const columns = chartColumns(colony.days, day).marked;
    assert.equal(columns.filter(Boolean).length, 1, `day ${day + 1} is marked once`);
  }
});

test("a young colony gets wide columns, a gap between days, and its marked day is a whole column", () => {
  const colony = grown(3);
  const span = colony.days[colony.days.length - 1].day + 1;
  const { heights, marked } = chartColumns(colony.days, 1);
  assert.deepEqual(heights.slice(0, 6).map((h) => h > 0), [true, true, true, true, true, false]);
  assert.equal(heights.slice(span * 6).filter((h) => h > 0).length, 0, "nothing past today");
  assert.deepEqual(marked.map((m, x) => (m ? x : -1)).filter((x) => x >= 0), [6, 7, 8, 9, 10]);
});

test("the back display stays inside its 160x80 and left of the status bar, and says what the chart or map shows", () => {
  // The colony with its map, the time-lapse and the "New colony?" card with the chart.
  const colony = grown(60);
  const live = { ...situation, map: mapPicture(colony, HOME_VIEW), place: viewName(HOME_VIEW) };
  for (const view of [storyOf(colony, live), storyOf(colony, { ...live, lapseIndex: 10 }), storyOf(colony, { ...live, asking: true })]) {
    const elements = backOf(view);
    for (const e of elements) {
      assert.ok(e.y >= 0 && e.y <= 71, `${e.id} at y ${e.y}`);
      assert.ok(e.x >= 4 && e.x <= 146, `${e.id} at x ${e.x}`);
      if (e.type === "text") assert.notEqual(e.font, "tiny", `${e.id}: tiny reads poorly on the back display`);
    }
    const caption = elements.find((e) => e.id === "b_l3");
    if (view.mode === "colony") {
      assert.ok(caption?.type === "text" && caption.text === "Screen 2 of 4, top level");
      assert.ok(elements.some((e) => e.id === "b_map"), "the live view has the map");
    } else assert.ok(caption?.type === "text" && caption.text.startsWith("Ants, day 1 to "));
  }
});

test("the map is 144x8, lights the screen in view, and tells which screens the nest has reached", () => {
  // A young colony, still on its home screen (it grows faster since Nov 29).
  const colony = grown(8);
  const rows = mapPicture(colony, HOME_VIEW).split("\n").slice(2 + 6);
  assert.equal(rows.length, MAP_H);
  assert.ok(rows.every((r) => r.length === MAP_W));
  // The home screen is columns 36-71 of the map, the top level rows 0-3: lit letters are capitals.
  for (let y = 0; y < MAP_H; y += 1) {
    for (let x = 0; x < MAP_W; x += 1) {
      const lit = rows[y][x] === rows[y][x].toUpperCase();
      assert.equal(lit, x >= 36 && x < 72 && y < 4, `map pixel ${x},${y}`);
    }
  }
  assert.ok(rows.join("").includes("O"), "the young nest shows, lit, on its home screen");
  assert.equal(viewDug(colony, HOME_VIEW), true);
  assert.equal(viewDug(colony, { screen: 3, level: 1 }), false);
});

test("the help lines name every control in the shared format, and fit left of the status bar", () => {
  const colony = grown(20);
  const help = (view: ReturnType<typeof storyOf>) =>
    backOf(view)
      .filter((e) => e.type === "text" && e.id.startsWith("b_help"))
      .map((e) => (e.type === "text" ? e.text : ""));
  assert.deepEqual(help(storyOf(colony, situation)), ["START: FOOD   OK: UP-DOWN", "TURN: ACROSS   HOLD START: REPLAY", "BACK: FOLLOW"]);
  assert.deepEqual(help(storyOf(colony, { ...situation, job: "updown", following: true })), ["START: FOOD   OK: ACROSS", "TURN: ANTS   HOLD START: REPLAY", "BACK: STOP"], "following, the wheel goes from ant to ant and Back stops it");
  assert.deepEqual(help(storyOf(colony, { ...situation, lapseIndex: 3 })), ["START: STOP   OK: STOP   TURN: STOP", "BACK: STOP"], "any control stops the time-lapse");
  assert.deepEqual(help(storyOf(colony, { ...situation, tips: true })), ["START: NEXT   OK: NEXT   TURN: NEXT", "BACK: END TIPS"]);
  assert.deepEqual(help(storyOf(colony, { ...situation, asking: true })), ["START: YES", "BACK: NO"]);
  // While the colony catches up the controls wait for it (no day is skipped); the bar's own held Back still leaves.
  assert.deepEqual(help(storyOf(colony, { ...situation, catchingUp: { to: 30, ahead: false } })), ["HOLD BACK: LEAVE"]);
  // The note says why the days are running (the time away, or "Skip ahead" in the settings) and how far they are.
  const noteOf = (ahead: boolean): string => {
    const view = storyOf(colony, { ...situation, catchingUp: { to: 30, ahead } });
    return view.mode === "colony" ? view.note : "";
  };
  assert.equal(noteOf(false), "Catching up: day 21 of 31");
  assert.equal(noteOf(true), "Skipping ahead: day 21 of 31");
  const big = backOf(storyOf(colony, { ...situation, asking: true })).find((e) => e.id === "b_big");
  assert.ok(big?.type === "text" && big.text === "New colony?");
  // Every line, in every case, from x 4 to 4 px short of the status bar (at x 148), in the bar's own `small` widths: a
  // line of 144 px read into the battery's figure ("LEAVE100"), so the last one says REPLAY (chosen in a play-test).
  for (const kind of ["live", "lapse", "tips", "ask", "catching"] as const) {
    for (const job of WHEEL_JOBS) for (const following of [false, true]) for (const line of helpOf(kind, job, following)) assert.ok(smallWidth(line) <= 140, `"${line}" is ${smallWidth(line)} px`);
  }
});

test("after a catch-up the note says how much time went by and what was dug, and fits the display", () => {
  assert.equal(awayNote(false, 3 * DAY_MIN, 48), "3 days went by: 48 cells dug");
  assert.equal(awayNote(false, DAY_MIN, 1), "1 day went by: 1 cell dug");
  assert.equal(awayNote(false, 9 * 60, 0), "9 hours went by", "under a day, in hours; nothing dug, nothing said of it");
  assert.equal(awayNote(true, 5 * DAY_MIN, 20), "Skipped 5 days: 20 cells dug");
  assert.equal(awayNote(false, 7 * DAY_MIN, -12), "7 days went by", "chambers filled in: no count");
  // The longest it can be, on the back display's note line (from x 4, 4 px short of the status bar at x 148).
  for (const note of [awayNote(false, 7 * DAY_MIN, 999), awayNote(true, 12 * DAY_MIN, 999)]) assert.ok(smallWidth(note) <= 140, `"${note}" is ${smallWidth(note)} px`);
});
