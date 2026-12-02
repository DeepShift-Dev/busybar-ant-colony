// Checks the colony's rules outside the BUSY Bar, with the app's own code: grows colonies for ten weeks and, after
// every day, checks what must always hold on the whole ground (four screens wide, two levels deep). Exits with an
// error and says what broke.
//
//   "$HOME/Applications/BUSY Bar Emulator.app/Contents/Resources/node/bin/node" tools/check_rules.ts [colonies] [days]
import { type Colony, DAY_MIN, catchUp, decode, encode, newColony } from "../src/colony.ts";
import { GRASS, H, TOPSOIL, VIEW_H, VIEW_W, W, at, roomOf, size, walkNeighbours } from "../src/nest.ts";

const colonies = Number(process.argv[2] ?? 12);
const days = Number(process.argv[3] ?? 70);
const failures: string[] = [];

function check(ok: boolean, what: string): void {
  if (!ok && failures.length < 20) failures.push(what);
}

/** Tunnels keep a wall of soil between them: no open 3x3 block outside a chamber. */
function wallsKept(c: Colony): boolean {
  const { dug } = c.nest;
  for (let y = TOPSOIL + 1; y < H - 1; y += 1) {
    for (let x = 1; x < W - 1; x += 1) {
      if (roomOf(c.nest, at(x, y)) >= 0) continue;
      let open = 0;
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) if (dug[at(x + dx, y + dy)] >= 0) open += 1;
      if (open === 9) return false;
    }
  }
  return true;
}

/** Every floor cell can be reached from an entrance (or from a tunnel that leaves the window). */
function allReachable(c: Colony): boolean {
  const { walk } = c.nest;
  const seen = new Set<number>();
  const queue: number[] = [];
  for (const x of c.nest.entrances) if (walk.has(at(x, TOPSOIL))) queue.push(at(x, TOPSOIL));
  for (let y = TOPSOIL; y < H; y += 1) for (const x of [0, W - 1]) if (walk.has(at(x, y))) queue.push(at(x, y));
  for (const q of queue) seen.add(q);
  for (let k = 0; k < queue.length; k += 1) {
    for (const n of walkNeighbours(c.nest, queue[k])) {
      if (!seen.has(n)) {
        seen.add(n);
        queue.push(n);
      }
    }
  }
  for (let i = 0; i < W * H; i += 1) if (walk.has(i) && !seen.has(i)) return false;
  return true;
}

/** Every floor cell is open, with an open cell above it (a tunnel is two cells high), and nothing open above the grass. */
function shapesSound(c: Colony): boolean {
  const { dug, walk } = c.nest;
  for (let i = 0; i < W * H; i += 1) {
    const y = Math.floor(i / W);
    if (y <= GRASS && dug[i] >= 0) return false;
    if (walk.has(i) && (dug[i] < 0 || (y > TOPSOIL && dug[i - W] < 0))) return false;
  }
  return true;
}

/** Every chamber lies whole on one screen: never across a screen's side or the line between the levels. */
function roomsWhole(c: Colony): boolean {
  return c.nest.rooms.every((r) => Math.floor(r.x0 / VIEW_W) === Math.floor(r.x1 / VIEW_W) && Math.floor((r.floor - r.height + 1) / VIEW_H) === Math.floor(r.floor / VIEW_H));
}

let checked = 0;
let deepest = 0;
for (let seed = 1; seed <= colonies; seed += 1) {
  const start = Date.UTC(2026, 10, 1);
  let colony = newColony(seed * 7919, start);
  for (let d = 1; d <= days; d += 1) {
    for (let h = 1; h <= 24; h += 1) catchUp(colony, start + ((d - 1) * 24 + h) * 3600000, 1);
    const where = `colony ${seed}, day ${d}`;
    check(wallsKept(colony), `${where}: two tunnels run into each other`);
    check(allReachable(colony), `${where}: a floor cell cannot be reached from an entrance`);
    check(shapesSound(colony), `${where}: a floor cell without its tunnel, or something open above the grass`);
    check(roomsWhole(colony), `${where}: a chamber crosses a screen's edge`);
    check(colony.cells === size(colony.nest), `${where}: the nest's size is counted wrong (${colony.cells}, not ${size(colony.nest)})`);
    check(colony.workers >= 3 && colony.workers < 700 && colony.food >= 0, `${where}: numbers out of range (${colony.workers} ants, ${colony.food} food)`);
    const text = encode(colony);
    const back = decode(text);
    check(back !== null && encode(back) === text, `${where}: the saved colony does not read back the same`);
    if (back !== null) colony = back;
    checked += 1;
  }
  for (let i = 0; i < W * H; i += 1) if (colony.nest.walk.has(i)) deepest = Math.max(deepest, Math.floor(i / W));
  // A clock set backwards changes nothing.
  const before = encode(colony);
  catchUp(colony, colony.at - 3600000, 1);
  check(encode(colony).replace(/"at":\d+/, "") === before.replace(/"at":\d+/, ""), `colony ${seed}: a clock set backwards changed the colony`);
}
check(decode("not a colony") === null && decode('{"v":3}') === null && decode("{}") === null, "unreadable saved data was accepted");

if (failures.length > 0) {
  console.error(`${failures.length} problem(s):\n  ${failures.join("\n  ")}`);
  process.exit(1);
}
console.log(`All rules held: ${colonies} colonies, ${checked} colony-days; the deepest floor dug is row ${deepest} of ${H}.`);
