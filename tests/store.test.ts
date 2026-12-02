// What the app keeps (src/store.ts) and its settings (src/appmeta/settings.json). Versions before the "New colony?"
// card kept a colony number from a "Colony number" setting; both are gone, and the colony saved with them must open
// unchanged. Run: npm test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, test } from "node:test";
import { type Colony, DAY_MIN, MAX_CATCH_UP_DAYS, catchUp, decode, encode, newColony } from "../src/colony.ts";
import { HOME, VIEW_H, VIEW_W, W } from "../src/nest.ts";
import { loadColony, loadView, saveColony, saveFed, saveView } from "../src/store.ts";

/** A stand-in for the BUSY Bar's localStorage, holding what the app saved. */
const kept = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, String(value)),
    removeItem: (key: string) => void kept.delete(key),
  },
});
beforeEach(() => kept.clear());

/** A colony grown `days` days. */
function grown(days: number): Colony {
  const end = Date.UTC(2026, 10, 28);
  const colony = newColony(41, end - days * DAY_MIN * 60000);
  const step = (MAX_CATCH_UP_DAYS - 20) * DAY_MIN * 60000;
  for (let t = end - (days - MAX_CATCH_UP_DAYS + 20) * DAY_MIN * 60000; t < end; t += step) catchUp(colony, t, 1);
  catchUp(colony, end, 1);
  return colony;
}

const noReport = (err: unknown): void => assert.fail(`nothing to report: ${String(err)}`);

test("the update keeps the colony: one saved with any colony number opens unchanged, and the number goes", () => {
  for (const number of ["1", "3", "99"]) {
    kept.clear();
    const text = encode(grown(90));
    // As the version with the "Colony number" setting left it.
    kept.set("colony", text);
    kept.set("number", number);
    kept.set("hint", "1");
    const colony = loadColony();
    assert.ok(colony !== null, `colony number ${number}: the colony opens`);
    assert.equal(encode(colony), text, `colony number ${number}: the colony is the same`);
    // Saved again: the same colony, the hints still seen, and the old number taken away.
    saveColony(colony, 0, noReport);
    assert.deepEqual(Object.fromEntries(kept), { colony: text, hint: "1" });
  }
});

/**
 * The colony as the one-screen version saved it (version 1): four letters a cell, its number on a 72-wide ground.
 * Only for a colony that has not left its home screen's top level.
 */
function encodeOld(colony: Colony): string {
  const DIGITS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  const two = (n: number): string => DIGITS[(n >> 6) & 63] + DIGITS[n & 63];
  const o = JSON.parse(encode(colony));
  const nest = colony.nest;
  let cells = "";
  for (let i = 0; i < nest.dug.length; i += 1) {
    if (nest.dug[i] < 0) continue;
    const x = (i % W) - HOME * VIEW_W;
    const y = Math.floor(i / W);
    assert.ok(x >= 0 && x < VIEW_W && y < VIEW_H, "the colony is still on its home screen");
    cells += two((y * VIEW_W + x) | (nest.walk.has(i) ? 2048 : 0)) + two(nest.dug[i]);
  }
  const shift = (x: number): number => x - HOME * VIEW_W;
  const days = colony.days.map((d) => [d.day, d.ants, d.young, d.food, d.size]);
  return JSON.stringify({ ...o, v: 1, cells, packed: "", project: null, days, entrances: o.entrances.map(shift), rooms: o.rooms.map((r: number[]) => [shift(r[0]), shift(r[1]), r[2], r[3], r[4]]) });
}

test("a colony saved by the one-screen version opens on its home screen, as it was", () => {
  const young = newColony(41, Date.UTC(2026, 10, 1));
  catchUp(young, Date.UTC(2026, 10, 9), 1);
  young.project = null;
  young.nest.packed.clear();
  const opened = decode(encodeOld(young));
  assert.ok(opened !== null, "the old colony opens");
  assert.equal(encode(opened), encode(young), "every cell, chamber, entrance and number where it was, on screen 2");
  assert.equal(opened.cells, young.cells);
});

test("the screen in view is kept: the app opens there again", () => {
  assert.equal(loadView(), null);
  saveView({ screen: 3, level: 1 }, noReport);
  assert.deepEqual(loadView(), { screen: 3, level: 1 });
  kept.set("view", "rubbish");
  assert.equal(loadView(), null);
});

test("with nothing saved there is no colony to open (a new one is founded), and food on the grass is saved", () => {
  assert.equal(loadColony(), null);
  const colony = grown(10);
  const dropped = colony.dropped;
  saveColony(colony, 3, noReport);
  assert.equal(colony.dropped, dropped, "the colony in use is not changed by saving");
  assert.equal(loadColony()?.dropped, dropped + 3, "food still lying on the grass is carried in while nobody watches");
});

test("the settings: no colony number, every other field and value kept, Sounds off, Show tips, Replay on open, Skip ahead, Tour the nest, New colony last, short words for the bar's Setup screen", () => {
  const file = JSON.parse(readFileSync(new URL("../src/appmeta/settings.json", import.meta.url), "utf8")) as {
    version: number;
    fields: Record<string, { type: string; label: string; default: unknown; description?: string; options?: { value: string; label: string }[]; min?: number; max?: number; step?: number }>;
  };
  assert.ok(file.version >= 9, "the version was raised for the colony number, Food sound, Sounds with Show tips, Rapid with Replay on open, Skip ahead, Tour the nest with Skip ahead's cap, and New colony with the tour on");
  assert.deepEqual(Object.keys(file.fields), ["look", "sky", "brightness", "pace", "sound", "show_tips", "replay", "skip", "tour", "new_colony"]);
  const values = Object.fromEntries(Object.entries(file.fields).map(([id, f]) => [id, f.options?.map((o) => o.value)]));
  assert.deepEqual(values, { look: ["sand", "earth"], sky: ["time", "day", "night"], brightness: ["bright", "dim", "night"], pace: ["natural", "quick", "rapid"], sound: undefined, show_tips: ["once", "always"], replay: undefined, skip: undefined, tour: ["off", "20s", "30s", "1m", "5m"], new_colony: undefined });
  const sound = file.fields.sound;
  assert.deepEqual([sound.type, sound.label, sound.default], ["boolean", "Sounds", false], "an on/off setting, off unless someone turns it on");
  assert.ok((sound.description ?? "").includes("patter") && (sound.description ?? "").includes("end of the ground"));
  const tips = file.fields.show_tips;
  assert.deepEqual([tips.type, tips.label, tips.default, tips.options?.map((o) => o.label)], ["enum", "Show tips", "once", ["Once", "Always"]]);
  assert.equal(tips.description, "Once: the tips show the first time the app opens. Always: they show every time it opens.");
  const replay = file.fields.replay;
  assert.deepEqual([replay.type, replay.label, replay.default], ["boolean", "Replay on open", false], "off unless someone turns it on");
  assert.ok((replay.description ?? "").includes("all eight"));
  // A number the bar's own Setup screen can change: 0 (nothing skipped) unless someone sets it, at most 5 (past that a
  // big colony's catch-up drags on, a play-test found).
  const skip = file.fields.skip;
  assert.deepEqual([skip.type, skip.label, skip.default, skip.min, skip.max, skip.step], ["integer", "Skip ahead", 0, 0, 5, 1]);
  const tour = file.fields.tour;
  assert.deepEqual([tour.type, tour.label, tour.default, tour.options?.map((o) => o.label)], ["enum", "Tour the nest", "30s", ["Off", "20 sec", "30 sec", "1 min", "5 min"]], "on by default (a play-test asked for it)");
  // A new colony is started from here (a held OK could be pressed by accident): off, and the app asks first.
  const fresh = file.fields.new_colony;
  assert.deepEqual([fresh.type, fresh.label, fresh.default], ["boolean", "New colony", false]);
  assert.ok((fresh.description ?? "").includes("asks first") && (fresh.description ?? "").includes("off and on again"));
  assert.ok((skip.description ?? "").includes("once for each change"));
  for (const [id, field] of Object.entries(file.fields)) {
    assert.ok(field.label.length <= 14, `${id}: label "${field.label}"`);
    for (const option of field.options ?? []) assert.ok(option.label.length <= 7, `${id}: choice "${option.label}" is cut on the bar`);
  }
});


test("food dropped since the colony was saved is kept at once, and comes back as food on the grass", () => {
  const colony = grown(10);
  saveColony(colony, 0, noReport);
  const dropped = loadColony()?.dropped ?? -1;
  saveFed(8, noReport);
  assert.equal(loadColony()?.dropped, dropped + 8, "an app stopped from outside keeps the food dropped");
  saveColony(colony, 0, noReport);
  assert.equal(kept.has("fed"), false, "saving the colony takes the food in");
  assert.equal(loadColony()?.dropped, dropped);
});
