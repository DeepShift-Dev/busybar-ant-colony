// How the nest grows (src/nest.ts, src/plan.ts, src/colony.ts). Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { type Colony, DAY_MIN, catchUp, encode, newColony } from "../src/colony.ts";
import { H, TOPSOIL, W, at, roomFloor, roomOf } from "../src/nest.ts";

const START = Date.UTC(2026, 10, 1);
const DAY_MS = DAY_MIN * 60000;

function grow(seed: number, days: number): Colony {
  const colony = newColony(seed, START);
  for (let d = 1; d <= days; d += 1) catchUp(colony, START + d * DAY_MS, 1);
  return colony;
}

/** No open 3x3 block outside a chamber: two tunnels never run together. */
function wallsKept(c: Colony): boolean {
  for (let y = TOPSOIL + 1; y < H - 1; y += 1) {
    for (let x = 1; x < W - 1; x += 1) {
      if (roomOf(c.nest, at(x, y)) >= 0) continue;
      let open = 0;
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) if (c.nest.dug[at(x + dx, y + dy)] >= 0) open += 1;
      if (open === 9) return false;
    }
  }
  return true;
}

test("a new colony has an entrance, a shaft down to the queen's chamber, and a few workers", () => {
  const c = newColony(11, START);
  assert.equal(c.nest.entrances.length, 1);
  const x = c.nest.entrances[0];
  assert.ok(c.nest.walk.has(at(x, TOPSOIL)), "the entrance opens the topsoil");
  const queen = c.nest.rooms.find((r) => r.role === "queen");
  assert.ok(queen !== undefined);
  assert.ok(roomFloor(queen).every((cell) => c.nest.walk.has(cell)), "the queen's chamber has a floor to walk on");
  assert.ok(c.workers >= 3 && c.days.length === 1);
});

test("the same seed grows the same nest", () => {
  assert.equal(encode(grow(5, 20)), encode(grow(5, 20)));
  assert.notEqual(encode(grow(5, 20)), encode(grow(6, 20)));
});

test("over weeks the nest grows, opens the chambers the colony needs, and keeps its walls", () => {
  for (const seed of [1, 2, 3]) {
    const week = grow(seed, 7);
    const later = grow(seed, 42);
    assert.ok(later.cells > week.cells * 1.4, `colony ${seed} grew from ${week.cells} to ${later.cells} cells`);
    assert.ok(later.workers > week.workers * 2, `colony ${seed} grew from ${week.workers} to ${later.workers} ants`);
    const roles = new Set(later.nest.rooms.map((r) => r.role));
    for (const role of ["queen", "nursery", "pantry", "bedroom"] as const) assert.ok(roles.has(role), `colony ${seed} has a ${role}`);
    assert.ok(wallsKept(later), `colony ${seed} keeps a wall between its tunnels`);
    assert.equal(later.days.length, 43, "a record for every day");
  }
});

test("a colony fed every day grows faster than one left alone", () => {
  const fed = newColony(4, START);
  const unfed = newColony(4, START);
  for (let d = 1; d <= 21; d += 1) {
    fed.dropped += 6;
    catchUp(fed, START + d * DAY_MS, 1);
    catchUp(unfed, START + d * DAY_MS, 1);
  }
  assert.ok(fed.workers > unfed.workers * 1.2, `${fed.workers} fed against ${unfed.workers}`);
});
