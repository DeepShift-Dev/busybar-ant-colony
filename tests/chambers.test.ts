// Chambers for different jobs, as in a real nest (asked for in a play-test): a grown colony digs every kind, each kind lies at
// its own depth, and each is drawn with what it holds: cocoons in a row in the cocoon rooms, heaped seeds in the
// granaries, fresh food in the pantries, husks and scraps in the rubbish room. A colony saved before then gets the
// new kinds from chambers it has spare. Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { type Colony, DAY_MIN, catchUp, decode, encode, newColony } from "../src/colony.ts";
import { type Role, ROLES, type Room, VIEW_H, VIEW_W, W, roomFloor } from "../src/nest.ts";
import { FOODS, LOOKS, PUPA, SCRAP, picture } from "../src/picture.ts";
import { HOME_VIEW, local, setView } from "../src/view.ts";

const START = Date.UTC(2026, 10, 1);

function grown(days: number, seed: number): Colony {
  let colony = newColony(seed, START);
  for (let d = 1; d <= days; d += 1) {
    catchUp(colony, START + d * DAY_MIN * 60000, 1);
    if (d % 10 === 0) colony = decode(encode(colony)) ?? colony;
  }
  return colony;
}

const colonies = [3, 11, 29].map((seed) => grown(110, seed));

/** The colours of the cells of a room's floor and the row above it, from the picture of its screen. */
function contents(colony: Colony, room: Room): string[] {
  setView({ screen: Math.floor(room.x0 / VIEW_W), level: room.floor >= VIEW_H ? 1 : 0 });
  const lines = picture(colony, LOOKS.sand).split("\n");
  const count = Number(lines[1].split(" ")[2]);
  const colors = new Map(lines.slice(2, 2 + count).map((line) => [line[0], line.slice(4)] as [string, string]));
  const rows = lines.slice(2 + count);
  const seen: string[] = [];
  for (const cell of roomFloor(room)) {
    for (const c of [cell, cell - W]) {
      const k = local(c);
      if (k >= 0) seen.push(colors.get(rows[Math.floor(k / VIEW_W)][k % VIEW_W]) ?? "");
    }
  }
  setView(HOME_VIEW);
  return seen;
}

test("a grown colony digs every kind of chamber, and the later kinds only once it has the workers for them", () => {
  for (const colony of colonies) {
    const kinds = new Set(colony.nest.rooms.map((r) => r.role));
    for (const role of ROLES) assert.ok(kinds.has(role), `colony ${colony.seed} has a ${role} (${[...kinds].join(", ")})`);
  }
  const young = grown(6, 3);
  const early = new Set(young.nest.rooms.map((r) => r.role));
  for (const role of ["granary", "midden"] as Role[]) assert.ok(!early.has(role), `a six-day colony has no ${role} yet`);
});

test("the queen, the fresh food, the cocoons and the rubbish stay on the top level", () => {
  for (const colony of colonies) {
    for (const room of colony.nest.rooms) {
      if (room.role === "queen" || room.role === "pantry" || room.role === "cocoon" || room.role === "midden") assert.ok(room.floor < VIEW_H, `${room.role} at row ${room.floor}`);
    }
  }
});

test("each kind of chamber is drawn with what it holds", () => {
  for (const colony of colonies) {
    const of = (role: Role): string[] => colony.nest.rooms.filter((r) => r.role === role).flatMap((room) => contents(colony, room));
    const cocoons = of("cocoon");
    const granary = of("granary");
    const pantry = of("pantry");
    const midden = of("midden");
    if (colony.pupae >= 2) assert.ok(cocoons.includes(PUPA), `colony ${colony.seed}: cocoons in the cocoon rooms`);
    assert.ok(!of("nursery").includes(PUPA), `colony ${colony.seed}: with a cocoon room, no cocoons among the grubs`);
    if (colony.food >= 5) assert.ok(granary.includes(FOODS[0]), `colony ${colony.seed}: seeds in the granary`);
    assert.ok(granary.every((c) => !FOODS.slice(1).includes(c)), "nothing but seeds in a granary");
    assert.ok(!pantry.includes(FOODS[0]), `colony ${colony.seed}: with a granary, no seeds among the fresh food`);
    assert.ok(midden.includes(SCRAP), `colony ${colony.seed}: scraps in the rubbish room`);
  }
});

test("a colony saved with only the first four kinds gets the later ones from chambers it has spare", () => {
  const colony = colonies[0];
  const before = colony.nest.rooms.map((r) => r.role);
  // As an older version would have saved it: the later kinds were nurseries, pantries and bedrooms.
  const back: Partial<Record<Role, Role>> = { cocoon: "nursery", granary: "pantry", midden: "bedroom" };
  for (const room of colony.nest.rooms) room.role = back[room.role] ?? room.role;
  const read = decode(encode(colony).replace('"v":3', '"v":2'));
  assert.ok(read !== null);
  const kinds = new Set(read.nest.rooms.map((r) => r.role));
  for (const role of ["cocoon", "granary", "midden"] as Role[]) assert.ok(kinds.has(role), `the old colony gets a ${role}`);
  for (const role of ["nursery", "pantry", "bedroom"] as Role[]) assert.ok(kinds.has(role), `and keeps a ${role}`);
  // Saved and read again, nothing more changes.
  const again = decode(encode(read).replace('"v":3', '"v":2'));
  assert.deepEqual(again?.nest.rooms.map((r) => r.role), read.nest.rooms.map((r) => r.role));
  colony.nest.rooms.forEach((room, k) => {
    room.role = before[k];
  });
});
