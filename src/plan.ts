// Choosing what the ants dig next: a tunnel that branches off toward the chamber the colony is short of (sideways,
// down, or up from a tunnel's ceiling), a new entrance broken through to the grass, or (in a grown-up colony) an old
// chamber or dead end filled in so another can be dug elsewhere. A growing colony digs down to the deep level too:
// nurseries and bedrooms deep down, the food near the top. The digging itself, one piece at a time, is in nest.ts.
//
// No device imports: tools/grow.ts and tools/check_rules.ts run this under Node.
import { H, LOW_FLOOR, type Nest, type Project, type Role, type Stones, TOP_FLOOR, TOPSOIL, VIEW_H, W, WALL, at, behind, canDig, nearOf, roomColumn, roomIn, roomRows, type Room, xOf, yOf } from "./nest.ts";
import { type Random, chance, pick, uniform } from "./random.ts";

/**
 * The depth each kind of chamber likes on the top level: the queen and the grubs deeper; cocoons nearer the warm top;
 * fresh food near the top, seeds a little lower where it is dry; the rubbish room near the top, out of the way.
 */
const DEPTH: Record<Role, readonly [number, number]> = {
  queen: [10, 13],
  nursery: [9, 13],
  pantry: [6, 10],
  bedroom: [6, 12],
  cocoon: [6, 11],
  granary: [7, 12],
  midden: [6, 11],
};

/** Kinds of chamber dug only on the top level: the queen's, the food the foragers bring in, cocoons, rubbish. */
const TOP_ONLY: readonly Role[] = ["queen", "pantry", "cocoon", "midden"];

/** The depth a tunnel that leads to no chamber goes to. */
const PLAIN_DEPTH: readonly [number, number] = [6, 13];

/** Depths on the deep level, for the grubs, the sleepers, seeds and plain tunnels (fresh food stays near the top). */
const DEEP_DEPTH: readonly [number, number] = [VIEW_H + 2, LOW_FLOOR - 1];

/** A screen the colony has not reached yet, for a big colony to head for: its middle column, and whether it is deep. */
export interface Toward {
  readonly x: number;
  readonly deep: boolean;
}

/** The depth range a new tunnel aims for: on the deep level with chance `deep` (never a chamber kept to the top). */
function depthRange(room: Role | undefined, rand: Random, deep: number, toward: Toward | null): readonly [number, number] {
  if (toward !== null) return toward.deep ? DEEP_DEPTH : PLAIN_DEPTH;
  if ((room === undefined || !TOP_ONLY.includes(room)) && chance(rand, deep)) return DEEP_DEPTH;
  return room !== undefined ? DEPTH[room] : PLAIN_DEPTH;
}

/**
 * Chooses a new tunnel: where it branches off, which way it heads, how deep it goes and what it leads to. Null when
 * no branch fits any more. `room` is the chamber it should end in; `exits` lets it run out at the ground's ends;
 * `deep` is the chance it heads for the deep level; `toward`, a screen not reached yet that it should head for.
 */
export function branch(nest: Nest, stone: Stones, rand: Random, wanted: Role | undefined, exits: boolean, deep = 0, toward: Toward | null = null): Project | null {
  // Heading for the deep level, a tunnel leads to no chamber that is kept to the top level.
  const room = toward !== null && toward.deep && wanted !== undefined && TOP_ONLY.includes(wanted) ? undefined : wanted;
  // The chambers' middles, as two plain lists, and which chamber spans each row (looked at for every cell sampled).
  const rooms = nest.rooms;
  const midX: number[] = [];
  const midY: number[] = [];
  for (let r = 0; r < rooms.length; r += 1) {
    midX.push((rooms[r].x0 + rooms[r].x1) / 2);
    midY.push(rooms[r].floor);
  }
  const rows = roomRows(nest);
  // A tunnel never aims above where it starts: a chamber kept near the top starts from above its deepest row.
  const deepest = room !== undefined && TOP_ONLY.includes(room) ? DEPTH[room][1] : H;
  // Plain numbers for each place a branch could start: the cells it may touch are worked out again only for the one
  // chosen, so the BUSY Bar never holds a list of them for every candidate at once.
  const candidates: { weight: number; cell: number; side: number; ahead: number; fx: number; fy: number }[] = [];
  // The cells are looked at directly, not through small helpers: on the BUSY Bar a call costs far more than the sum
  // (planning a tunnel took 0.7 to 1.7 s there, Dec 2). The results are the same.
  const dug = nest.dug;
  const sb = stone.bits;
  // A couple of dozen floor cells picked at random are plenty, and keep this quick on the BUSY Bar.
  const picked = sample(nest, rand, SAMPLES);
  for (let p = 0; p < picked.length; p += 1) {
    const i = picked[p];
    const x = i % W;
    const y = (i - x) / W;
    if (y < TOP_FLOOR || y > deepest) continue;
    const inRoom = roomIn(nest, rows, x, y);
    // How far it is from the chambers: a branch far from them has room to go somewhere.
    let far = 99;
    for (let r = 0; r < midX.length; r += 1) far = Math.min(far, Math.abs(midX[r] - x) + 2 * Math.abs(midY[r] - y));
    // From a chamber only out of the ends of its floor. Side 0 goes down from the floor, UP up from the ceiling.
    const sides = inRoom < 0 ? ALL_SIDES : x === rooms[inRoom].x0 ? LEFT_SIDE : x === rooms[inRoom].x1 ? RIGHT_SIDE : NO_SIDE;
    for (let si = 0; si < sides.length; si += 1) {
      const side = sides[si];
      const up = side === UP;
      const fx = up ? x : x + side;
      const fy = up ? y - 2 : side === 0 ? y + 1 : y;
      // Heading for a screen not reached yet: only branches that head its way.
      if (toward !== null && (up ? toward.deep : side !== 0 && side !== (toward.x >= x ? 1 : -1))) continue;
      // Room to go straight for its first steps.
      let straight = true;
      if (side === 0 && y > LOW_FLOOR - 4) straight = false;
      if (up && y - 5 < TOP_FLOOR) straight = false;
      for (let k = 1; k <= 4 && straight; k += 1) {
        const sx = up || side === 0 ? x : x + side * k;
        const sy = up ? y - 1 - k : side === 0 ? y + k : y;
        if (sx < 0 || sx >= W || sy > LOW_FLOOR) straight = false;
        else {
          const c = sy * W + sx;
          if ((sb[c >> 3] & (1 << (c & 7))) !== 0 || dug[c] >= 0) straight = false;
        }
      }
      if (!straight) continue;
      // Soil ahead, counted in every other column.
      let free = 0;
      const ahead = toward !== null && (side === 0 || up) ? (toward.x >= x ? 1 : -1) : side === 0 || up ? (hashSide(i) ? 1 : -1) : side;
      for (let dx = 1; dx <= 10; dx += 2) {
        const cx = x + ahead * dx;
        if (cx < 0 || cx >= W) continue;
        for (let dy = up ? -5 : -1; dy <= (up ? -1 : 3); dy += 1) {
          const cy = y + dy;
          if (cy < TOP_FLOOR || cy >= H) continue;
          const c = cy * W + cx;
          if (dug[c] < 0 && (sb[c >> 3] & (1 << (c & 7))) === 0) free += 2;
        }
      }
      if (free < 14) continue;
      // Climbing only to the top level's upper half: a branch up from the deep level is a way back up, not a room.
      if (up && room !== undefined && y >= VIEW_H) continue;
      let weight = Math.min(far, 30) * (free / 50) + 1;
      // The nearer the screen it heads for, the likelier.
      if (toward !== null) weight *= 1 + 6 * (1 - Math.min(1, Math.abs(toward.x - x) / (W / 2)));
      candidates.push({ weight: weight * weight, cell: i, side, ahead, fx, fy });
    }
  }
  // Drawn by weight; whether the first steps keep their walls (the slow check) is asked only of the ones drawn.
  let chosen: (typeof candidates)[number] | null = null;
  for (let tries = 0; tries < CHECKS && chosen === null; tries += 1) {
    let total = 0;
    for (const c of candidates) total += c.weight;
    if (total <= 0) return null;
    let roll = rand() * total;
    let drawn = candidates[candidates.length - 1];
    for (let k = 0; k < candidates.length; k += 1) {
      roll -= candidates[k].weight;
      if (roll <= 0) {
        drawn = candidates[k];
        break;
      }
    }
    if (canDig(nest, stone, drawn.fx, drawn.fy, new Set(branchNear(nest, drawn.cell, drawn.side)), false)) chosen = drawn;
    else drawn.weight = 0;
  }
  if (chosen === null) return null;
  const { cell, side, ahead } = chosen;
  const x = xOf(cell);
  const y = yOf(cell);
  const up = side === UP;
  const [lo, hi] = depthRange(room, rand, deep, toward);
  const aim = Math.floor(uniform(rand, lo, hi + 1));
  // Up a tunnel climbs to somewhere above; otherwise it never aims above where it starts.
  const depth = up ? Math.max(TOP_FLOOR + 1, Math.min(aim, y - 5)) : Math.max(y, aim);
  const angle = up ? (ahead > 0 ? -0.8 : Math.PI + 0.8) : side === 0 ? Math.PI / 2 + (ahead > 0 ? -0.5 : 0.5) * uniform(rand, 0.3, 1) : side > 0 ? uniform(rand, 0.15, 0.7) : Math.PI - uniform(rand, 0.15, 0.7);
  return {
    kind: "tunnel",
    x,
    y: up ? y - 1 : y,
    angle,
    ax: 0,
    ay: 0,
    // Long enough to get down (or up) to its depth, and a little way on (a good way on, heading for a new screen).
    left: Math.floor(toward !== null ? uniform(rand, 18, 36) : uniform(rand, 6, 15)) + Math.abs(depth - y),
    depth,
    near: branchNear(nest, cell, side),
    trail: [cell, cell - W],
    steps: 0,
    lx: up ? 0 : side,
    ly: up ? -1 : side === 0 ? 1 : 0,
    room,
    exit: exits,
    climb: up || undefined,
    reach: toward !== null || undefined,
  };
}

/** Floor cells looked at for a branch, and candidates whose first steps are checked at most, a branch at a time. */
const SAMPLES = 28;
const CHECKS = 8;

/** A branch up from a tunnel's ceiling (its side, as branch() counts them). */
const UP = 2;
/** The ways a branch may leave a floor cell: from a tunnel any, from a chamber only out of the ends of its floor. */
const ALL_SIDES: readonly number[] = [-1, 0, 1, UP];
const LEFT_SIDE: readonly number[] = [-1];
const RIGHT_SIDE: readonly number[] = [1];
const NO_SIDE: readonly number[] = [];

/** Which way a branch down or up heads first: the cell's own coin, so it does not use up the colony's chances. */
const hashSide = (i: number): boolean => (Math.imul(i + 1, 0x9e3779b1) >>> 16) % 2 === 0;

/** The cells a branch leaving floor cell `cell` sideways (or down, side 0; up, UP) may touch: its parent, behind it. */
function branchNear(nest: Nest, cell: number, side: number): number[] {
  if (side === UP) return behind(nearOf(nest, cell, WALL), xOf(cell), yOf(cell) - 1, 0, -1);
  return behind(nearOf(nest, cell, WALL), xOf(cell), yOf(cell), side, side === 0 ? 1 : 0);
}

/** A new entrance: a shaft dug up from a shallow tunnel to the grass, well away from the other entrances. */
export function breakout(nest: Nest, stone: Stones, rand: Random): Project | null {
  // Shallow tunnels far from the other entrances first: each part of a wide nest gets its own way out. Only a few,
  // drawn by weight, are checked for room to dig up (the slow part on the BUSY Bar).
  // The floors are found a byte of the floor bits at a time (a row starts on a byte), the same cells in the same order.
  const spots: { weight: number; i: number }[] = [];
  const bits = nest.walk.bits;
  const doors = nest.entrances;
  const rows = roomRows(nest);
  // The columns 18 or more from every entrance (and 4 from the ends), as a mask for each byte of a row: in a wide nest
  // most are not, and whole bytes are passed over at once.
  const far = new Uint8Array(W / 8);
  for (let x = 4; x <= W - 5; x += 1) far[x >> 3] |= 1 << (x & 7);
  for (let e = 0; e < doors.length; e += 1) {
    for (let x = Math.max(4, doors[e] - 17), end = Math.min(W - 5, doors[e] + 17); x <= end; x += 1) far[x >> 3] &= ~(1 << (x & 7));
  }
  for (let k = (W * TOP_FLOOR) >> 3, end = (W * (SHAFT_FROM + 1)) >> 3; k < end; k += 1) {
    const v = bits[k] & far[k % (W / 8)];
    if (v === 0) continue;
    for (let b = 0; b < 8; b += 1) {
      if ((v & (1 << b)) === 0) continue;
      const i = k * 8 + b;
      const x = i % W;
      if (x < 4 || x > W - 5) continue;
      let gap = W;
      for (let e = 0; e < doors.length; e += 1) gap = Math.min(gap, Math.abs(doors[e] - x));
      const y = (i - x) / W;
      if (gap < 18 || roomIn(nest, rows, x, y) >= 0) continue;
      spots.push({ weight: (SHAFT_FROM + 1 - y) * Math.min(gap, 72), i });
    }
  }
  for (let tries = 0; tries < CHECKS && spots.length > 0; tries += 1) {
    let total = 0;
    for (let n = 0; n < spots.length; n += 1) total += spots[n].weight;
    let roll = rand() * total;
    // The first spot the roll falls in (the first one if none does), without a call for each spot.
    let k = 0;
    for (let n = 0; n < spots.length; n += 1) {
      roll -= spots[n].weight;
      if (roll <= 0) {
        k = n;
        break;
      }
    }
    const { i } = spots[k];
    spots.splice(k, 1);
    const x = xOf(i);
    const y = yOf(i);
    const near = behind(nearOf(nest, i, WALL), x, y - 1, 0, -1);
    // The shaft starts from the tunnel's ceiling, the cell above this floor.
    if (!canDig(nest, stone, x, y - 2, new Set(near), true)) continue;
    return { kind: "tunnel", x, y: y - 1, angle: -Math.PI / 2, ax: 0, ay: 0, left: 14, depth: TOPSOIL, near, trail: [i, i - W], steps: 0, lx: 0, ly: -1, up: true };
  }
  return null;
}

/** The deepest floor a shaft to the grass is dug up from. */
const SHAFT_FROM = 13;

/** A chamber that may be filled in to make way for a new one: never the queen's, never the last of its kind. */
export function fillable(nest: Nest, rand: Random): Project | null {
  // Each choice as one number, a chamber's index or a dead end's last cell (-1 - cell): only the one drawn is worked
  // out cell by cell (on the BUSY Bar, working out every one took most of a second, Dec 2). The same choice as before.
  const choices: number[] = [];
  const kinds: Partial<Record<Role, number>> = {};
  for (const room of nest.rooms) kinds[room.role] = (kinds[room.role] ?? 0) + 1;
  for (let r = 0; r < nest.rooms.length; r += 1) {
    const room = nest.rooms[r];
    if (room.role === "queen") continue;
    if ((kinds[room.role] ?? 0) < 2) continue;
    // Only a chamber at the end of the line: filling one that tunnels go on from would cut them off.
    if (ways(nest, room) > 1) continue;
    choices.push(r);
  }
  // Dead-end tunnels, back to where they branch. The floors are found byte by byte of the floor bits: the BUSY Bar is
  // slow at looking at every cell of the ground one at a time.
  const bits = nest.walk.bits;
  const rows = roomRows(nest);
  const row = W / 8;
  const last = bits.length;
  for (let k = (W * (TOPSOIL + 2)) >> 3; k < last; k += 1) {
    const v = bits[k];
    if (v === 0) continue;
    // Each floor's neighbours a byte at a time (as walkCount): left and right from this byte and the ones beside it, up
    // and down a row away. A dead end has exactly one.
    const l = ((v << 1) | (bits[k - 1] >> 7)) & 0xff;
    const r = (v >> 1) | (k + 1 < last ? (bits[k + 1] & 1) << 7 : 0);
    const u = bits[k - row];
    const d = k + row < last ? bits[k + row] : 0;
    const one = v & (l | r | u | d) & ~((l & r) | (l & u) | (l & d) | (r & u) | (r & d) | (u & d));
    if (one === 0) continue;
    for (let i = k * 8; i < k * 8 + 8; i += 1) {
      if ((one & (1 << (i & 7))) === 0) continue;
      const x = i % W;
      const y = (i - x) / W;
      if (y <= TOPSOIL + 1 || x === 0 || x === W - 1) continue;
      if (roomIn(nest, rows, x, y) >= 0) continue;
      const steps = deadEnd(nest, rows, i, null);
      if (steps >= 4 && steps < 30) choices.push(-1 - i);
    }
  }
  if (choices.length === 0) return null;
  const chosen = pick(rand, choices);
  if (chosen < 0) {
    const groups: number[][] = [];
    deadEnd(nest, rows, -1 - chosen, groups);
    return { kind: "fill", room: -1, groups };
  }
  // A chamber, from the far end back to the tunnel it hangs on, whichever side that is.
  const room = nest.rooms[chosen];
  const leftIn = room.x0 > 0 && nest.walk.has(at(room.x0 - 1, room.floor));
  const groups: number[][] = [];
  for (let x = room.x0; x <= room.x1; x += 1) groups.push(roomColumn(room, x));
  if (leftIn) groups.reverse();
  return { kind: "fill", room: chosen, groups };
}

/**
 * How many steps a dead end runs from its end back to where it branches (at most 30), and into `groups` (unless null)
 * its cells, a group a step.
 */
function deadEnd(nest: Nest, rows: readonly (readonly number[])[], end: number, groups: number[][] | null): number {
  const bits = nest.walk.bits;
  let cell = end;
  let from = -1;
  let steps = 0;
  while (steps < 30) {
    // Its floor neighbours but the one it came from (as walkNeighbours: left, right, up, down): the way on, if one.
    const x = cell % W;
    let ways = 0;
    let next = -1;
    let c = cell - 1;
    if (x > 0 && c !== from && (bits[c >> 3] & (1 << (c & 7))) !== 0) {
      ways += 1;
      next = c;
    }
    c = cell + 1;
    if (x < W - 1 && c !== from && (bits[c >> 3] & (1 << (c & 7))) !== 0) {
      ways += 1;
      if (next < 0) next = c;
    }
    c = cell - W;
    if (c >= 0 && c !== from && (bits[c >> 3] & (1 << (c & 7))) !== 0) {
      ways += 1;
      if (next < 0) next = c;
    }
    c = cell + W;
    if (c < W * H && c !== from && (bits[c >> 3] & (1 << (c & 7))) !== 0) {
      ways += 1;
      if (next < 0) next = c;
    }
    if (ways !== 1) break;
    const y = (cell - x) / W;
    if (rows[y].length > 0 && roomIn(nest, rows, x, y) >= 0) break;
    // A dead end that went up from a tunnel ends in that tunnel's ceiling, which stays.
    if (next === cell + W) break;
    if (groups !== null) {
      const group = [cell];
      if (nest.dug[cell - W] >= 0 && !nest.walk.has(cell - W)) group.push(cell - W);
      groups.push(group);
    }
    steps += 1;
    from = cell;
    cell = next;
  }
  return steps;
}

/**
 * How many floor cells outside a chamber lead into it, counted up to two (more than one is all that is asked). Its
 * cells are a dome (roomColumn), so the cells just outside it are known: above and below each column, beside its end
 * columns, and where a column is shorter than the one beside it. Only those are looked at, with no lists or sets
 * (looking at every cell's neighbours took the BUSY Bar a third of a second a fill, Dec 2). The same answer.
 */
function ways(nest: Nest, room: Room): number {
  const bits = nest.walk.bits;
  const { x0, x1, floor, height } = room;
  let first = -1;
  let found = 0;
  /** A cell just outside: counted when it is floor, once. */
  const look = (x: number, y: number): void => {
    if (found > 1 || x < 0 || x >= W || y < 0 || y >= H) return;
    const c = y * W + x;
    if ((bits[c >> 3] & (1 << (c & 7))) === 0 || c === first) return;
    if (first < 0) first = c;
    found += 1;
  };
  let before = 0;
  for (let x = x0; x <= x1 + 1; x += 1) {
    const rows = x > x1 ? 0 : Math.min(height, 2 + Math.min(x - x0, x1 - x));
    if (x <= x1) {
      look(x, floor - rows);
      look(x, floor + 1);
    }
    // Between this column and the one before (or the ground beside an end), the taller one's cells the shorter lacks.
    if (x === x0) for (let k = 0; k < rows; k += 1) look(x0 - 1, floor - k);
    else if (rows > before) for (let k = before; k < rows; k += 1) look(x - 1, floor - k);
    else for (let k = rows; k < before; k += 1) look(x, floor - k);
    before = rows;
  }
  return found;
}

/** Cells looked at, at most, to sample a big nest's floors: the BUSY Bar is slow at long loops. */
const MOST_LOOKS = 1600;

/**
 * Up to `count` floor cells below the topsoil, picked at random: from every floor within the nest's span (its
 * chambers and entrances, and a margin), or for a big nest, from cells looked at at random within it.
 */
function sample(nest: Nest, rand: Random, count: number): number[] {
  let lo = W;
  let hi = 0;
  for (const r of nest.rooms) {
    lo = Math.min(lo, r.x0);
    hi = Math.max(hi, r.x1);
  }
  for (const e of nest.entrances) {
    lo = Math.min(lo, e);
    hi = Math.max(hi, e);
  }
  lo = Math.max(0, lo - 24);
  hi = Math.min(W - 1, hi + 24);
  const span = hi - lo + 1;
  const rows = H - TOP_FLOOR;
  const floors: number[] = [];
  if (span * rows <= MOST_LOOKS) {
    // A byte of the floor bits at a time, skipping empty ones: every floor in the span, in order.
    const wb = nest.walk.bits;
    for (let y = TOP_FLOOR; y < H; y += 1) {
      const first = y * W + lo;
      const last = y * W + hi;
      for (let k = first >> 3; k <= last >> 3; k += 1) {
        const v = wb[k];
        if (v === 0) continue;
        for (let b = 0; b < 8; b += 1) {
          const i = k * 8 + b;
          if (i >= first && i <= last && (v & (1 << b)) !== 0) floors.push(i);
        }
      }
    }
  } else {
    // Up to MOST_LOOKS looks, so each is kept to its two random numbers: the cell and its bit worked out here (on the
    // BUSY Bar this search was most of the time a tunnel took to plan, Dec 2). (Finding only `count` would be quicker,
    // but colonies came out short of pantries more often.)
    const seen = new Set<number>();
    const wb = nest.walk.bits;
    for (let k = 0; k < MOST_LOOKS && floors.length < count * 3; k += 1) {
      const x = lo + ((rand() * span) | 0);
      const i = (TOP_FLOOR + ((rand() * rows) | 0)) * W + x;
      if ((wb[i >> 3] & (1 << (i & 7))) !== 0 && !seen.has(i)) {
        seen.add(i);
        floors.push(i);
      }
    }
  }
  for (let k = 0; k < Math.min(count, floors.length); k += 1) {
    const j = k + Math.floor(rand() * (floors.length - k));
    const t = floors[k];
    floors[k] = floors[j];
    floors[j] = t;
  }
  return floors.slice(0, count);
}
