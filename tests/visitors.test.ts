// Rare visitors (src/visitors.ts) and how the ants take them (src/ants.ts): how often visitors come, where they go,
// the rain's course, the ants keeping inside, and food landing with or without the patter (Sounds). Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { type Crowd, LEAF_FOOD, dropCrumb, foodSpot, landLeaf, newCrowd, populate, spawn, takeCover, update } from "../src/ants.ts";
import { type Colony, DAY_MIN, catchUp, newColony } from "../src/colony.ts";
import { GRASS, HOME, VIEW_W, at, xOf } from "../src/nest.ts";
import { type Random, randomOf } from "../src/random.ts";
import { type Visitor, type VisitorKind, newVisitor, sceneOf, waitFor } from "../src/visitors.ts";
import { grassRow, groundOf, onGrass } from "../src/walk.ts";

const START = Date.UTC(2026, 10, 1);
const MIN_MS = 60000;
const HOUR_MS = 60 * MIN_MS;
const flat = (): number => GRASS;
/** The home screen's first column: the colony is founded there, and the view starts there. */
const X0 = HOME * VIEW_W;
/** A visitor's cells are the screen's own, 72 a row. */
const screenCell = (x: number, y: number): number => y * VIEW_W + x;

/** Watches for `hours` from a launch, as the app does: a wait, a visitor, a wait... The visitors that came. */
function watch(rand: Random, hours: number, quick: boolean): Visitor[] {
  const seen: Visitor[] = [];
  let now = START;
  let next = now + waitFor(rand, quick);
  while (next < START + hours * HOUR_MS) {
    const v = newVisitor(rand, next, seen[seen.length - 1]?.kind ?? null, "day", 30);
    seen.push(v);
    now = v.end;
    next = now + waitFor(rand, quick);
  }
  return seen;
}

test("a visitor comes about six times in a day of watching, and never soon after another", () => {
  const rand = randomOf({ state: 7 });
  // A working day with the app open, at the natural pace, many times over.
  const days = Array.from({ length: 2000 }, () => watch(rand, 9, false));
  const mean = days.reduce((n, d) => n + d.length, 0) / days.length;
  assert.ok(mean > 5 && mean < 7, `about six a day, not ${mean.toFixed(2)}`);
  assert.ok(days.every((d) => d.length >= 2 && d.length <= 14), "never none and never a crowd in a day");
  for (const d of days) {
    assert.ok(d[0].start - START >= 30 * MIN_MS, "none in the first half hour after opening");
    for (let k = 1; k < d.length; k += 1) assert.ok(d[k].start - d[k - 1].end >= 30 * MIN_MS, "half an hour at least between two");
  }
  // A whole day and night: about fifteen.
  const whole = Array.from({ length: 500 }, () => watch(rand, 24, false).length);
  const perDay = whole.reduce((n, k) => n + k, 0) / whole.length;
  assert.ok(perDay > 12 && perDay < 19, `${perDay.toFixed(1)} in 24 hours`);
  // At the quick pace a colony day is an hour: about three in it, ten minutes apart at least.
  const hours = Array.from({ length: 2000 }, () => watch(rand, 1, true));
  const quick = hours.reduce((n, d) => n + d.length, 0) / hours.length;
  assert.ok(quick > 2 && quick < 3.5, `about three a colony day at the quick pace, not ${quick.toFixed(2)}`);
  for (const d of hours) for (let k = 1; k < d.length; k += 1) assert.ok(d[k].start - d[k - 1].end >= 10 * MIN_MS);
});

test("every kind comes, never the same kind twice running, and a butterfly is a moth at night", () => {
  const rand = randomOf({ state: 3 });
  const count: Record<VisitorKind, number> = { beetle: 0, rain: 0, leaf: 0, butterfly: 0 };
  let last: VisitorKind | null = null;
  for (let k = 0; k < 4000; k += 1) {
    const v = newVisitor(rand, START, last, k % 2 === 0 ? "day" : "night", 30);
    assert.notEqual(v.kind, last);
    assert.equal(v.night, k % 2 === 1);
    count[v.kind] += 1;
    last = v.kind;
  }
  for (const [kind, n] of Object.entries(count)) assert.ok(n > 4000 * 0.12, `${kind}: ${n} of 4000`);
});

test("each visitor stays in the sky and on the grass, takes under a minute, and is gone when it ends", () => {
  const rand = randomOf({ state: 11 });
  for (let k = 0; k < 400; k += 1) {
    const v = newVisitor(rand, START, null, k % 3 === 0 ? "night" : "day", k % 4 === 0 ? -1 : 3 + (k % 60));
    assert.ok(v.end - v.start > 5000 && v.end - v.start < 60000, `${v.kind} lasts ${v.end - v.start} ms`);
    let shown = 0;
    for (let t = v.start; t < v.end; t += 50) {
      const s = sceneOf(v, t, flat);
      assert.equal(s.cells.length, s.colors.length);
      for (const c of s.cells) assert.ok(c >= 0 && c < VIEW_W * (GRASS + 1), `${v.kind}: cell ${c} below the grass`);
      if (s.cells.length > 0 || s.raining) shown += 1;
    }
    assert.ok(shown > 40, `${v.kind} is seen for a while (${shown} frames)`);
    const after = sceneOf(v, v.end, flat);
    assert.ok(after.over && after.cells.length === 0 && !after.inside && after.clouds === 0 && !after.raining, `${v.kind} is gone at its end`);
  }
});

test("a leaf lands where there is room for food, from the far side; with no room it blows past", () => {
  const rand = randomOf({ state: 5 });
  const leaf = (landX: number): Visitor => {
    for (;;) {
      const v = newVisitor(rand, START, null, "day", landX);
      if (v.kind === "leaf") return v;
    }
  };
  const v = leaf(10);
  assert.equal(v.dir, -1, "a spot on the left: it comes from the right");
  const before = sceneOf(v, v.end - 1, flat);
  assert.ok(!before.landed && before.cells.includes(screenCell(11, GRASS)), "just before landing it is on the grass at its spot");
  assert.ok(sceneOf(v, v.end, flat).landed);
  const past = leaf(-1);
  for (let t = past.start; t <= past.end; t += 100) assert.ok(!sceneOf(past, t, flat).landed);
});

test("rain: clouds gather, rain falls, the ants keep inside a little longer, and the sky clears", () => {
  let v: Visitor;
  const rand = randomOf({ state: 9 });
  do v = newVisitor(rand, START, null, "day", -1);
  while (v.kind !== "rain");
  const at = (s: number) => sceneOf(v, START + s * 1000, flat);
  assert.ok(at(1).clouds >= 1 && !at(1).raining && at(1).inside, "clouds first, the ants already going in");
  assert.ok(at(10).clouds === 3 && at(10).raining && at(10).inside);
  assert.ok(!at(37).raining && at(37).inside, "the rain has stopped; the ants wait a moment");
  assert.ok(!at(39).inside && at(39).clouds >= 1, "out again while the sky clears");
  assert.ok(at(42).over && at(42).clouds === 0);
});

/** A colony some weeks old, its ants on the move for a while. */
function busyColony(seed: number): { colony: Colony; crowd: Crowd; rand: Random; now: number } {
  const colony = newColony(seed, START);
  for (let d = 1; d <= 30; d += 1) catchUp(colony, START + d * DAY_MIN * MIN_MS, 1);
  const crowd = newCrowd();
  const rand = randomOf({ state: seed });
  let now = START + 30 * DAY_MIN * MIN_MS;
  populate(colony, crowd, now, rand);
  dropCrumb(colony, crowd, rand);
  for (let k = 0; k < 900; k += 1, now += 100) update(colony, crowd, now, rand, false);
  return { colony, crowd, rand, now };
}

const inSightOnGrass = (crowd: Crowd) => crowd.ants.filter((a) => !a.gone && a.trail.length > 0 && onGrass(a.trail[0]));
const out = (crowd: Crowd) => crowd.ants.filter((a) => !a.gone && a.trail.length === 0);

test("rain sends the ants inside in a hurry, foragers stay away till it stops, and then they go out again", () => {
  let wasOnGrass = 0;
  let wasAway = 0;
  for (const seed of [4, 21, 33, 7, 12, 50]) {
    const busy = busyColony(seed);
    const { colony, crowd, rand } = busy;
    let now = busy.now;
    crowd.inside = true;
    takeCover(colony, crowd, now, () => true, "Hurrying inside out of the rain");
    for (const ant of inSightOnGrass(crowd)) assert.ok(ant.hurry, `seed ${seed}: worker ${ant.id} on the grass hurries`);
    const away = out(crowd).map((a) => a.id);
    wasOnGrass += inSightOnGrass(crowd).length;
    wasAway += away.length;
    // Thirty seconds of rain, the app looking every 100 ms as it does.
    for (let k = 0; k < 300; k += 1, now += 100) {
      takeCover(colony, crowd, now, () => true, "Hurrying inside out of the rain");
      update(colony, crowd, now, rand, false);
    }
    assert.deepEqual(inSightOnGrass(crowd).map((a) => a.id), [], `seed ${seed}: nobody left on the grass`);
    for (const id of away) assert.ok(out(crowd).some((a) => a.id === id), `seed ${seed}: forager ${id} waits out of sight`);
    for (const ant of crowd.ants) assert.ok(!["forage", "fetch"].includes(ant.job) || ant.trail.length === 0, `seed ${seed}: no job leads out`);
    // The rain stops: within a few minutes someone is out on the grass again.
    crowd.inside = false;
    let seenOut = false;
    for (let k = 0; k < 3000 && !seenOut; k += 1, now += 100) {
      update(colony, crowd, now, rand, false);
      seenOut = inSightOnGrass(crowd).length > 0;
    }
    assert.ok(seenOut, `seed ${seed}: the ants go out again`);
  }
  assert.ok(wasOnGrass >= 2 && wasAway >= 2, `the colonies had ants on the grass (${wasOnGrass}) and out of sight (${wasAway}) when it rained`);
});

test("a beetle sends home only the ants near it", () => {
  const { colony, crowd, rand, now } = busyColony(8);
  crowd.ants.length = 0;
  const g = groundOf(colony);
  const near = spawn(colony, crowd, now, rand);
  const far = spawn(colony, crowd, now, rand);
  assert.ok(near !== null && far !== null);
  const on = (x: number): number => at(X0 + x, grassRow(g, X0 + x));
  near.trail = [on(6), on(5), on(4)];
  far.trail = [on(62), on(61), on(60)];
  near.rethink = false;
  far.rethink = false;
  const beetle = X0 + 12;
  assert.ok(takeCover(colony, crowd, now, (x) => Math.abs(x - beetle) <= 10, "Hurrying away from a beetle"));
  assert.equal(near.job, "shelter");
  assert.ok(near.hurry && near.path.length > 0 && !onGrass(near.path[near.path.length - 1]), "it hurries to a tunnel");
  assert.notEqual(far.job, "shelter");
  assert.ok(xOf(far.trail[0]) === X0 + 62 && !far.hurry);
});

test("food the person drops lands with the patter; a leaf lands as food without it", () => {
  const { colony, crowd, rand, now } = busyColony(13);
  crowd.crumbs.length = 0;
  crowd.landed = 0;
  const crumb = dropCrumb(colony, crowd, rand);
  assert.ok(typeof crumb === "object");
  update(colony, crowd, now, rand, false);
  assert.equal(crowd.landed, 0, "still falling");
  update(colony, crowd, now + 100, rand, false);
  assert.equal(crowd.landed, 1, "landed: one patter");
  crowd.landed = 0;
  const spot = foodSpot(colony, crowd, rand);
  assert.ok(spot >= 0);
  assert.ok(landLeaf(colony, crowd, spot));
  assert.equal(crowd.crumbs[crowd.crumbs.length - 1].kind, LEAF_FOOD);
  update(colony, crowd, now + 200, rand, false);
  assert.equal(crowd.landed, 0, "nobody dropped the leaf: no sound");
  assert.ok(!landLeaf(colony, crowd, spot), "a spot taken meanwhile: the leaf is gone");
});
