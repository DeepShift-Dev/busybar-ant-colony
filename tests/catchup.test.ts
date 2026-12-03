// How the colony catches up for the time the app was closed (src/colony.ts, src/playback.ts), and how it is saved.
// Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { DAY_MIN, HEAD_START_DAYS, MAX_CATCH_UP_DAYS, advance, catchUp, day, decode, encode, newColony, owed } from "../src/colony.ts";
import { CARD_FROM_MIN, MIN_STAY, RUN_MS, lapseScreens, planCatchUp, runSome, startLapse, stepLapse } from "../src/playback.ts";

const START = Date.UTC(2026, 10, 1);
const HOUR_MS = 3600000;

test("the colony is owed the time since it was last brought up to date, at the pace", () => {
  const c = newColony(3, START);
  assert.equal(owed(c, START + 2 * HOUR_MS, 1), 120);
  assert.equal(owed(c, START + 2 * HOUR_MS, 24), 120 * 24, "Quick: a colony day every hour");
});

test("a clock set backwards owes nothing, and an absence beyond the limit is forgiven", () => {
  const c = newColony(3, START);
  assert.equal(owed(c, START - HOUR_MS, 1), 0);
  assert.equal(c.at, START - HOUR_MS, "the colony's clock follows the bar's");
  const years = owed(c, START + 3 * 365 * 24 * HOUR_MS, 1);
  assert.equal(years, MAX_CATCH_UP_DAYS * DAY_MIN);
});

test("a week away caught up in one go is the same week as seven daily visits", () => {
  const once = newColony(8, START);
  const daily = newColony(8, START);
  catchUp(once, START + 7 * 24 * HOUR_MS, 1);
  for (let d = 1; d <= 7; d += 1) catchUp(daily, START + d * 24 * HOUR_MS, 1);
  assert.equal(day(once), 7);
  assert.equal(day(daily), 7);
  assert.equal(once.days.length, daily.days.length);
  assert.ok(Math.abs(once.workers - daily.workers) < 0.5, `${once.workers} against ${daily.workers} ants`);
});

test("a catch-up cut short by leaving goes on next time from where it stopped", () => {
  const c = newColony(9, START);
  const now = START + 5 * 24 * HOUR_MS;
  const all = owed(c, now, 1);
  advance(c, all / 2, 1);
  const back = decode(encode(c));
  assert.ok(back !== null);
  assert.ok(Math.abs(owed(back, now, 1) - all / 2) < 1, "half of the time is still owed after saving and reading back");
});

test("saved data reads back the same, and anything else is refused", () => {
  const c = newColony(12, START);
  catchUp(c, START + 10 * 24 * HOUR_MS, 1);
  const text = encode(c);
  assert.equal(encode(decode(text) ?? newColony(0, 0)), text);
  for (const bad of ["", "not a colony", "{}", '{"v":4}', text.replace('"v":3', '"v":"3"'), text.replace('"v":3', '"v":4'), text.replace(/"days":"[^"]*"/, '"days":""'), text.replace(/"days":"([^"]*)"/, '"days":"$1x"'), text.replace(/"cells":"([^"]{9})/, '"cells":"$1zz')]) {
    assert.equal(decode(bad), null, bad.slice(0, 30));
  }
});

test("a catch-up runs behind the card in slices of about a quarter second of the bar's time, every minute owed and no more, and the time-lapse reaches today a picture at a time, the same days each, going where the colony grew", () => {
  // A slice runs the colony for about RUN_MS of the bar's time, then lets the card and the controls have a moment.
  const quick = newColony(4, START);
  const all = planCatchUp(quick, 5 * DAY_MIN);
  assert.equal(all.to, 5, "it runs to day 6 (from 0: 5)");
  assert.equal(all.cells, quick.cells, "and remembers the nest's size, to say what was dug");
  runSome(quick, all, 1, () => 0);
  assert.equal(all.left, 0, "with time to spare, all of it in one slice");
  assert.equal(day(quick), 5);
  let clock = 0;
  const later = newColony(4, START);
  const slow = planCatchUp(later, 5 * DAY_MIN);
  runSome(later, slow, 1, () => (clock += 100));
  assert.ok(slow.left > 0 && slow.left < 5 * DAY_MIN, "on a slow bar it stops once RUN_MS have gone");
  assert.ok(RUN_MS <= 300, "Back is answered within about a third of a second");
  while (slow.left > 0) runSome(later, slow, 1, () => (clock += 100));
  assert.equal(encode(later), encode(quick), "in slices or in one go, the same days: none skipped");
  assert.ok(CARD_FROM_MIN <= DAY_MIN, "an absence of a day or more runs behind the card");
  const c = newColony(2, START);
  assert.equal(startLapse(c.days), null, "nothing to look back on on the first day");
  for (let d = 1; d <= 80; d += 1) catchUp(c, START + d * 24 * HOUR_MS, 1);
  const lapse = startLapse(c.days);
  assert.ok(lapse !== null);
  let pictures = 1;
  while (stepLapse(lapse, c.days)) pictures += 1;
  assert.equal(lapse.index, c.days.length - 1);
  assert.ok(pictures <= 37, `${pictures} pictures`);
  // Steady: every picture the same number of days on (give or take the rounding), and none skipped.
  const steady = startLapse(c.days);
  assert.ok(steady !== null);
  const step = steady.last / steady.frames;
  let before = steady.day;
  for (let k = 1; k <= 8; k += 1) {
    stepLapse(steady, c.days);
    assert.equal(steady.frame, k, "one picture at a time");
    assert.ok(Math.abs(steady.day - before - step) <= 1, `picture ${k}: ${steady.day - before} days on, not ${step.toFixed(1)}`);
    before = steady.day;
  }
  assert.equal(steady.day, Math.round((8 * steady.last) / steady.frames));
  assert.ok(c.days[steady.index].day <= steady.day && (steady.index + 1 >= c.days.length || c.days[steady.index + 1].day > steady.day));
  // Where it shows each picture: where the colony dug most, starting at home, never flickering.
  const screens = lapseScreens(c.nest.dug, steady, 1);
  assert.equal(screens[0], 1);
  assert.equal(screens.length, steady.frames + 1);
  // It stays at least MIN_STAY pictures on each screen (a move costs the bar about twice a picture's time).
  let stay = 0;
  for (let k = 1; k < screens.length; k += 1) {
    stay += 1;
    if (screens[k] !== screens[k - 1]) {
      assert.ok(stay >= MIN_STAY, `moved after ${stay} pictures`);
      stay = 0;
    }
  }
  assert.ok(screens.every((s) => s >= 0 && s < 8));
});

test("a new colony has its head start of digging done, but its counter starts at Day 1", () => {
  const bare = newColony(5, START);
  const c = newColony(5, START, HEAD_START_DAYS);
  assert.equal(day(c), 0, "Day 1");
  assert.deepEqual(c.days.map((r) => r.day), [0], "one record, for Day 1");
  assert.ok(c.cells > bare.cells + 30, `it has dug (${bare.cells} cells to ${c.cells})`);
  assert.ok(c.workers > bare.workers, "and has more workers");
  assert.ok(c.nest.dug.every((d) => d <= 0), "everything dug is dated Day 1");
  assert.equal(c.at, START, "its clock is now: nothing to catch up");
  assert.equal(startLapse(c.days), null, "nothing to look back on yet");
});
