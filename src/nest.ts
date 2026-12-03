// The shape of the nest: what the ants have dug, and the rules for where they dig next.
//
// The colony's ground is four screens wide and two deep: 288x32 cells, one per pixel. The front display shows one
// screen of it at a time (72x16, see view.ts):
//
//   rows 0-2    the sky and the grass; ants on the grass walk on row 2
//   row 3       topsoil, opened only by an entrance
//   rows 4-15   soil: the top level
//   rows 16-31  deeper soil: the deep level, with no sky
//
// A tunnel is two cells high: the floor an ant walks on and the cell above it. Chambers are low domes with a flat
// floor, 3 or 4 rows high. Floors stay between rows 5 and 30. A colony is founded on the second screen of the top
// level and spreads sideways and down as it grows.
//
// Tunnels are dug one floor cell at a time by a "digging front" that heads in a direction (an angle), wobbles a
// little, sinks (or climbs) toward the depth it wants and then levels out, and keeps a wall of soil between itself
// and every other tunnel. That is all it takes for the shape to look like a real nest. Every open cell keeps the day
// it was dug, so the time-lapse can show any day again. What to dig next is chosen in plan.ts.
//
// No device imports: tools/grow.ts runs this under Node to try the colony's growth over weeks.
import { type Random, chance, uniform, wobble } from "./random.ts";

/** One screen of the front display, and the ground: so many screens wide and levels deep. */
export const VIEW_W = 72;
export const VIEW_H = 16;
export const SCREENS = 4;
export const LEVELS = 2;
export const W = VIEW_W * SCREENS;
export const H = VIEW_H * LEVELS;
/** The screen a colony is founded on, counted from 0. */
export const HOME = 1;
export const GRASS = 2;
export const TOPSOIL = 3;
export const TOP_FLOOR = 5;
export const LOW_FLOOR = H - 2;

/**
 * What a chamber is for, as in a real nest: the queen's; nurseries for eggs and grubs; cocoon rooms for the young
 * spinning into ants; pantries for fresh food (leaves, berries, crumbs); granaries for seeds; bedrooms; and a rubbish
 * room (a midden) for husks and scraps. Saved by its place in ROLES: new kinds go on the end.
 */
export type Role = "queen" | "nursery" | "pantry" | "bedroom" | "cocoon" | "granary" | "midden";
export const ROLES: readonly Role[] = ["queen", "nursery", "pantry", "bedroom", "cocoon", "granary", "midden"];

export interface Room {
  /** First and last column of its floor, the floor's row, and its height (3 or 4 rows). */
  readonly x0: number;
  readonly x1: number;
  readonly floor: number;
  readonly height: number;
  role: Role;
}

export interface Nest {
  /** The day each open cell was dug; -1 for soil. */
  readonly dug: Int16Array;
  /** Where an ant may stand: tunnel floors and chamber floors. */
  readonly walk: Bits;
  /** The day each cell filled in again lately was filled (it shows as freshly packed soil for a while). */
  readonly packed: Map<number, number>;
  readonly rooms: Room[];
  /** The column of each entrance, and the crumbs of soil carried out of it (the heap beside it grows with them). */
  readonly entrances: number[];
  readonly heaps: number[];
}

/** What the ants are digging, one piece at a time. */
export type Project =
  | {
      kind: "tunnel";
      /** The floor cell dug last, the heading, and Bresenham-like leftovers that make the staircase. */
      x: number;
      y: number;
      angle: number;
      ax: number;
      ay: number;
      left: number;
      /** The depth it sinks to and then follows. */
      depth: number;
      /** Cells it may touch: the stretch of tunnel it branched from (for its first few steps), and the last few it dug. */
      near: number[];
      trail: number[];
      steps: number;
      /** The way it leaves the tunnel it branched from, kept for its first steps so it does not hug it. */
      lx: number;
      ly: number;
      /**
       * The chamber to open at its end, if any. Up: an entrance dug toward the grass. Climb: a branch up from a
       * tunnel's ceiling. Exit: it may run out at the ground's ends.
       */
      room?: Role;
      up?: boolean;
      climb?: boolean;
      exit?: boolean;
      /** It heads for a screen the colony has not reached: dug at full pace, however much room the colony has. */
      reach?: boolean;
    }
  | { kind: "room"; room: number; cols: number[] }
  /** Filling in: groups of cells, one group a piece, and the room it was (-1 for a tunnel). */
  | { kind: "fill"; room: number; groups: number[][] };

export const at = (x: number, y: number): number => y * W + x;
export const xOf = (i: number): number => i % W;
export const yOf = (i: number): number => (i - (i % W)) / W;
export const inside = (x: number, y: number): boolean => x >= 0 && x < W && y >= 0 && y < H;

export function emptyNest(): Nest {
  const dug = new Int16Array(W * H);
  dug.fill(-1);
  return { dug, walk: new Bits(), packed: new Map(), rooms: [], entrances: [], heaps: [] };
}

/** How many cells are open: the size of the nest. */
export function size(nest: Nest): number {
  let n = 0;
  for (let i = 0; i < nest.dug.length; i += 1) if (nest.dug[i] >= 0) n += 1;
  return n;
}

/** The floor cells of a room, left to right. */
export function roomFloor(room: Room): number[] {
  const list: number[] = [];
  for (let x = room.x0; x <= room.x1; x += 1) list.push(at(x, room.floor));
  return list;
}

/** The cells of one column of a room, floor first: a dome, so the outer columns are lower. */
export function roomColumn(room: Room, x: number): number[] {
  const fromEdge = Math.min(x - room.x0, room.x1 - x);
  const rows = Math.min(room.height, 2 + fromEdge);
  const list: number[] = [];
  for (let k = 0; k < rows; k += 1) list.push(at(x, room.floor - k));
  return list;
}

export function roomCells(room: Room): number[] {
  const list: number[] = [];
  for (let x = room.x0; x <= room.x1; x += 1) list.push(...roomColumn(room, x));
  return list;
}

/** The room a cell lies in, or -1. */
export function roomOf(nest: Nest, i: number): number {
  const x = xOf(i);
  const y = yOf(i);
  for (let r = 0; r < nest.rooms.length; r += 1) {
    const room = nest.rooms[r];
    if (x >= room.x0 && x <= room.x1 && y <= room.floor && y > room.floor - room.height) return r;
  }
  return -1;
}

/**
 * For roomIn: the rooms whose span covers each row, in order. A search over many cells makes it once, instead of looking
 * at every room for each cell (that was a good part of a plan's time on the BUSY Bar, Dec 2).
 */
export function roomRows(nest: Nest): number[][] {
  const rows: number[][] = [];
  for (let y = 0; y < H; y += 1) rows.push([]);
  for (let r = 0; r < nest.rooms.length; r += 1) {
    const room = nest.rooms[r];
    for (let y = Math.max(0, room.floor - room.height + 1); y <= room.floor && y < H; y += 1) rows[y].push(r);
  }
  return rows;
}

/** The room the cell at `x`, `y` lies in, or -1: the same answer as roomOf, from roomRows. */
export function roomIn(nest: Nest, rows: readonly (readonly number[])[], x: number, y: number): number {
  const list = rows[y];
  for (let k = 0; k < list.length; k += 1) {
    const room = nest.rooms[list[k]];
    if (x >= room.x0 && x <= room.x1) return list[k];
  }
  return -1;
}

/** Opens a cell on `day`; 1 when it was soil until now (the nest grew by a cell), else 0. */
function open(nest: Nest, i: number, day: number): number {
  if (nest.packed.size > 0) nest.packed.delete(i);
  if (nest.dug[i] >= 0) return 0;
  nest.dug[i] = day;
  return 1;
}

// ---------------------------------------------------------------- the ground

/**
 * One yes or no for every cell of the ground, a bit a cell: a byte a cell would take 9 KiB of the BUSY Bar's memory
 * for each. Which cells are stone, and which are floor an ant can walk on.
 */
export class Bits {
  readonly bits = new Uint8Array((W * H) >> 3);
  has(i: number): boolean {
    return i >= 0 && i < W * H && (this.bits[i >> 3] & (1 << (i & 7))) !== 0;
  }
  add(i: number): void {
    this.bits[i >> 3] |= 1 << (i & 7);
  }
  remove(i: number): void {
    this.bits[i >> 3] &= ~(1 << (i & 7));
  }
}
export type Stones = Bits;

/** Stones in the soil, which the ants dig around. From the colony's seed, never saved. */
export function stones(seed: number): Stones {
  const stone = new Bits();
  let state = seed ^ 0x5eed;
  const rand = (): number => {
    state = (Math.imul(state, 1103515245) + 12345) | 0;
    return ((state >>> 8) & 0xffff) / 65536;
  };
  const shapes = [["##"], ["###"], [".#", "##"], ["##", "##"], [".##", "###"], ["##.", "###"], [".##.", "####", ".##."]];
  // A few on each screen of the top level, more and bigger ones deeper down.
  const count = SCREENS * (3 + Math.floor(rand() * 3)) + SCREENS * LEVELS * 2;
  for (let s = 0; s < count; s += 1) {
    const deep = s >= SCREENS * 3 && rand() < 0.75;
    const shape = shapes[Math.floor(rand() * (deep ? shapes.length : shapes.length - 1))];
    const x0 = 2 + Math.floor(rand() * (W - 6));
    const top = deep ? VIEW_H : 6;
    const y0 = top + Math.floor(rand() * (H - 1 - top - shape.length + 1));
    shape.forEach((row, dy) => {
      for (let dx = 0; dx < row.length; dx += 1) if (row[dx] === "#" && inside(x0 + dx, y0 + dy)) stone.add(at(x0 + dx, y0 + dy));
    });
  }
  return stone;
}

// ---------------------------------------------------------------- founding

/** A young colony: an entrance shaft, a short tunnel and the queen's chamber. Day 0. */
export function found(rand: Random, stone: Stones): Nest {
  const nest = emptyNest();
  for (let tries = 0; tries < 40; tries += 1) {
    const ex = HOME * VIEW_W + Math.floor(uniform(rand, 22, 50));
    const dir = chance(rand, 0.5) ? 1 : -1;
    const depth = Math.floor(uniform(rand, 7, 10));
    const room: Room = { x0: dir > 0 ? ex + 3 : ex - 3 - 8, x1: dir > 0 ? ex + 3 + 8 : ex - 3, floor: depth, height: 4, role: "queen" };
    const cellsToOpen: number[] = [];
    const floors: number[] = [];
    for (let y = TOPSOIL; y <= depth; y += 1) floors.push(at(ex, y));
    for (let k = 1; k <= 2; k += 1) floors.push(at(ex + dir * k, depth));
    for (const f of floors) cellsToOpen.push(f, f - W);
    cellsToOpen.push(...roomCells(room));
    if (cellsToOpen.some((i) => stone.has(i))) continue;
    for (const i of cellsToOpen) if (yOf(i) >= TOPSOIL) open(nest, i, 0);
    for (const f of floors) nest.walk.add(f);
    for (const f of roomFloor(room)) nest.walk.add(f);
    nest.rooms.push(room);
    nest.entrances.push(ex);
    nest.heaps.push(8);
    return nest;
  }
  throw new Error("no room to found the colony");
}

// ---------------------------------------------------------------- digging

/** Cells of soil kept between two tunnels, and between a tunnel and a chamber it does not lead to. */
export const WALL = 2;

/** Whether a floor cell (and the cell above it) may be dug: soil, on the ground, a wall from other tunnels. */
export function canDig(nest: Nest, stone: Stones, x: number, y: number, near: ReadonlySet<number>, up: boolean): boolean {
  const lowest = up ? TOPSOIL : TOP_FLOOR;
  if (x < 0 || x >= W || y < lowest || y > LOW_FLOOR) return false;
  const f = at(x, y);
  const u = f - W;
  if (stone.has(f) || (yOf(u) >= TOPSOIL && stone.has(u))) return false;
  if (nest.dug[f] >= 0) return false;
  // The cells looked at directly, not through helpers (a call is dear on the BUSY Bar); the same order and result.
  const dug = nest.dug;
  for (let pass = 0; pass < 2; pass += 1) {
    const c = pass === 0 ? f : u;
    const cx = c % W;
    const cy = (c - cx) / W;
    for (let dy = -WALL; dy <= WALL; dy += 1) {
      const ny = cy + dy;
      if (ny < TOPSOIL || ny >= H) continue;
      for (let dx = -WALL; dx <= WALL; dx += 1) {
        const nx = cx + dx;
        if (nx < 0 || nx >= W) continue;
        const n = ny * W + nx;
        if (n === f || n === u || dug[n] < 0) continue;
        if (!near.has(n)) return false;
      }
    }
  }
  return true;
}

/**
 * The cells a new branch may touch as it leaves a floor cell: the open cells around it that belong to the same
 * stretch of tunnel (joined to it within reach), not another tunnel that happens to pass close by.
 */
export function nearOf(nest: Nest, f: number, reach: number): number[] {
  const x0 = xOf(f);
  const y0 = yOf(f);
  const seen = new Set<number>([f]);
  const queue = [f];
  const dug = nest.dug;
  // Breadth first, right, left, down, up, as before: no shifting of the queue and no little arrays (dear on the bar).
  for (let head = 0; head < queue.length; head += 1) {
    const c = queue[head];
    const cx = c % W;
    const cy = (c - cx) / W;
    for (let d = 0; d < 4; d += 1) {
      const x = d === 0 ? cx + 1 : d === 1 ? cx - 1 : cx;
      const y = d === 2 ? cy + 1 : d === 3 ? cy - 1 : cy;
      if (x < 0 || x >= W || y < 0 || y >= H || Math.abs(x - x0) > reach || y - y0 > reach || y0 - y > reach + 1) continue;
      const n = y * W + x;
      if (seen.has(n) || dug[n] < 0) continue;
      seen.add(n);
      queue.push(n);
    }
  }
  return Array.from(seen);
}

/** What a tunnel may touch now: its own last cells, and while it is young, the tunnel it branched from. */
function allowed(p: Extract<Project, { kind: "tunnel" }>): Set<number> {
  return new Set(p.trail.concat(p.near));
}

/**
 * Of the cells near a branch point, those not ahead of it: a new branch may touch the tunnel it leaves, but not
 * another stretch of it that runs alongside the way the branch goes.
 */
export function behind(cells: number[], x0: number, y0: number, dx: number, dy: number): number[] {
  const out: number[] = [];
  for (let k = 0; k < cells.length; k += 1) {
    const c = cells[k];
    const x = c % W;
    if ((x - x0) * dx + ((c - x) / W - y0) * dy <= 0) out.push(c);
  }
  return out;
}

/**
 * Whether a floor cell would bring a tunnel back alongside itself: next to any of its own floor cells but the last
 * two (those make the staircase of a sloping tunnel). Its own last cells are let through the wall check, so a
 * tunnel that curls round would otherwise run along its own side.
 */
function turnsBack(p: Extract<Project, { kind: "tunnel" }>, x: number, y: number): boolean {
  // The trail is floor, cell above, floor, cell above...: its floors are the even entries, the newest last.
  for (let k = 0; k < p.trail.length - 4; k += 2) {
    const t = p.trail[k];
    if (Math.abs(xOf(t) - x) <= 1 && Math.abs(yOf(t) - y) <= 2) return true;
  }
  return false;
}

/** A tunnel that may not run out at the ground's ends turns back inward this near them, toward this heading. */
const EDGE_MARGIN = 4;
const EDGE_TURN = 0.3;

/** The deepest floor a tunnel may dig: one aiming for the top level stays on it (as the one-screen nest did). */
const deepestFor = (p: Extract<Project, { kind: "tunnel" }>): number => (p.depth < VIEW_H ? VIEW_H - 2 : LOW_FLOOR);

/** One step of a tunnel's front: the next floor cell toward its heading, or null when it is blocked. */
function nextCell(nest: Nest, stone: Stones, p: Extract<Project, { kind: "tunnel" }>, rand: Random): [number, number] | null {
  // The heading wanders a little, sinks toward the depth it wants, then levels out.
  if (!p.up) {
    p.angle += 0.22 * wobble(rand);
    const east = Math.cos(p.angle) >= 0;
    const level = east ? 0.05 : Math.PI - 0.05;
    if (p.y < p.depth - 2) p.angle += ((east ? 0.9 : Math.PI - 0.9) - p.angle) * 0.25;
    else if (p.y > p.depth + 2) p.angle += ((east ? -0.7 : Math.PI + 0.7) - p.angle) * 0.25;
    else p.angle += (level - p.angle) * 0.5;
    // Away from the ground's ends, unless this one may run out there.
    if (!p.exit && (p.x < EDGE_MARGIN || p.x >= W - EDGE_MARGIN)) {
      const away = p.x < EDGE_MARGIN ? EDGE_TURN : Math.PI - EDGE_TURN;
      p.angle += (away - p.angle) * 0.6;
    }
    p.angle = Math.max(-0.8, Math.min(Math.PI + 0.8, p.angle));
  }
  const near = allowed(p);
  const deepest = deepestFor(p);
  if (p.steps < 2) {
    const nx = p.x + p.lx;
    const ny = p.y + p.ly;
    return ny <= deepest && canDig(nest, stone, nx, ny, near, p.up === true) ? [nx, ny] : null;
  }
  const tries = p.up ? [0, 0.6, -0.6] : [0, 0.5, -0.5, 1.0, -1.0];
  for (const turn of tries) {
    const a = p.angle + (chance(rand, 0.5) ? turn : -turn);
    const cx = Math.cos(a);
    const cy = Math.sin(a);
    const ax = p.ax + Math.abs(cx);
    const ay = p.ay + Math.abs(cy);
    const horizontal = ax >= ay;
    const nx = p.x + (horizontal ? (cx >= 0 ? 1 : -1) : 0);
    const ny = p.y + (horizontal ? 0 : cy >= 0 ? 1 : -1);
    if (ny <= deepest && !turnsBack(p, nx, ny) && canDig(nest, stone, nx, ny, near, p.up === true)) {
      p.ax = horizontal ? ax - 1 : ax;
      p.ay = horizontal ? ay : ay - 1;
      if (turn !== 0) p.angle = a;
      return [nx, ny];
    }
  }
  return null;
}

export interface Dug {
  /** Whether something was dug. */
  readonly dug: boolean;
  /** Cells the nest grew by (fewer than none when an old tunnel was filled in). */
  readonly grew: number;
  /** The project is finished: what to do next (a chamber at the tunnel's end), or nothing. */
  readonly done: boolean;
  readonly then: Project | null;
}

const NOTHING: Dug = { dug: false, grew: 0, done: true, then: null };

/** Digs the next piece of a project on `day`. */
export function digOne(nest: Nest, stone: Stones, p: Project, day: number, rand: Random): Dug {
  if (p.kind === "fill") {
    const group = p.groups.shift();
    if (group === undefined) return NOTHING;
    let grew = 0;
    for (const i of group) {
      // Soil again, and it shows as freshly packed soil for a while.
      if (nest.dug[i] >= 0) grew -= 1;
      nest.dug[i] = -1;
      nest.walk.remove(i);
      nest.packed.set(i, day);
    }
    return { dug: true, grew, done: p.groups.length === 0, then: null };
  }
  if (p.kind === "room") {
    const room = nest.rooms[p.room];
    const x = p.cols.shift();
    if (room === undefined || x === undefined) return NOTHING;
    let grew = 0;
    for (const i of roomColumn(room, x)) grew += open(nest, i, day);
    nest.walk.add(at(x, room.floor));
    return { dug: true, grew, done: p.cols.length === 0, then: null };
  }
  if (p.left <= 0) return { dug: false, grew: 0, done: true, then: chamberAtEnd(nest, stone, p, rand) };
  const next = nextCell(nest, stone, p, rand);
  if (next === null) return { dug: false, grew: 0, done: true, then: chamberAtEnd(nest, stone, p, rand) };
  const [x, y] = next;
  // A shaft up to the grass starts from the tunnel's ceiling: the ants climb through it, so it is floor too.
  if ((p.up || p.climb) && p.steps === 0) nest.walk.add(at(p.x, p.y));
  const f = at(x, y);
  let grew = open(nest, f, day);
  if (y - 1 >= TOPSOIL) grew += open(nest, f - W, day);
  nest.walk.add(f);
  p.x = x;
  p.y = y;
  p.left -= 1;
  p.steps += 1;
  p.trail.push(f, f - W);
  while (p.trail.length > 12) p.trail.shift();
  if (p.up && y === TOPSOIL) {
    // Broke through to the grass: a new entrance.
    nest.entrances.push(x);
    nest.heaps.push(0);
    return { dug: true, grew, done: true, then: null };
  }
  if (p.exit && (x === 0 || x === W - 1)) return { dug: true, grew, done: true, then: null };
  // Once it has gone a little way and reached its depth, the chamber opens where it first fits.
  if (p.room !== undefined && p.steps >= 4 && Math.abs(p.y - p.depth) <= 1) {
    const room = chamberAtEnd(nest, stone, p, rand);
    if (room !== null) return { dug: true, grew, done: true, then: room };
  }
  return { dug: true, grew, done: false, then: null };
}

/** A chamber where a tunnel ended, if the tunnel was meant to lead to one and there is room for it. */
function chamberAtEnd(nest: Nest, stone: Stones, p: Extract<Project, { kind: "tunnel" }>, rand: Random): Project | null {
  if (p.room === undefined) return null;
  const first = Math.cos(p.angle) >= 0 ? 1 : -1;
  // A chamber may touch only the tunnel's own last cells, never the tunnel it branched from: a dome dug beside that
  // one would run into it.
  const near = new Set(p.trail);
  const widest = Math.floor(uniform(rand, 8, 13));
  for (const dir of [first, -first]) {
    for (const width of widest > 8 ? [widest, 8] : [widest]) {
      const height = p.y >= 7 ? 4 : 3;
      const x0 = dir > 0 ? p.x + 1 : p.x - width;
      const room: Room = { x0, x1: x0 + width - 1, floor: p.y, height, role: p.room };
      if (!roomFits(nest, stone, room, near)) continue;
      nest.rooms.push(room);
      const cols: number[] = [];
      for (let k = 0; k < width; k += 1) cols.push(dir > 0 ? x0 + k : room.x1 - k);
      return { kind: "room", room: nest.rooms.length - 1, cols };
    }
  }
  return null;
}

function roomFits(nest: Nest, stone: Stones, room: Room, near: ReadonlySet<number>): boolean {
  if (room.x0 < 1 || room.x1 > W - 2 || room.floor - room.height + 1 < TOP_FLOOR - 1 || room.floor > LOW_FLOOR) return false;
  // Each chamber whole on one screen: never across a screen's side edge or the line between the levels.
  if (Math.floor(room.x0 / VIEW_W) !== Math.floor(room.x1 / VIEW_W)) return false;
  if (Math.floor((room.floor - room.height + 1) / VIEW_H) !== Math.floor(room.floor / VIEW_H)) return false;
  const list = roomCells(room);
  for (const c of list) if (stone.has(c) || nest.dug[c] >= 0) return false;
  const cells = new Set(list);
  for (const c of list) {
    const cx = xOf(c);
    const cy = yOf(c);
    for (let dy = -WALL; dy <= WALL; dy += 1) {
      for (let dx = -WALL; dx <= WALL; dx += 1) {
        const n = at(cx + dx, cy + dy);
        if (!inside(cx + dx, cy + dy) || nest.dug[n] < 0 || cells.has(n)) continue;
        if (!near.has(n)) return false;
      }
    }
  }
  return true;
}

// ---------------------------------------------------------------- floors and faces

/** The floor cells an ant can step to from a floor cell: left, right, up, down (asked often: the bits read here). */
export function walkNeighbours(nest: Nest, i: number): number[] {
  const x = i % W;
  const b = nest.walk.bits;
  const out: number[] = [];
  let c = i - 1;
  if (x > 0 && (b[c >> 3] & (1 << (c & 7))) !== 0) out.push(c);
  c = i + 1;
  if (x < W - 1 && (b[c >> 3] & (1 << (c & 7))) !== 0) out.push(c);
  c = i - W;
  if (c >= 0 && (b[c >> 3] & (1 << (c & 7))) !== 0) out.push(c);
  c = i + W;
  if (c < W * H && (b[c >> 3] & (1 << (c & 7))) !== 0) out.push(c);
  return out;
}

/** How many floor cells an ant can step to from a cell, without making a list (for searches over many cells). */
export function walkCount(nest: Nest, i: number): number {
  const x = i % W;
  const b = nest.walk.bits;
  let n = 0;
  let c = i - 1;
  if (x > 0 && (b[c >> 3] & (1 << (c & 7))) !== 0) n += 1;
  c = i + 1;
  if (x < W - 1 && (b[c >> 3] & (1 << (c & 7))) !== 0) n += 1;
  c = i - W;
  if (c >= 0 && (b[c >> 3] & (1 << (c & 7))) !== 0) n += 1;
  c = i + W;
  if (c < W * H && (b[c >> 3] & (1 << (c & 7))) !== 0) n += 1;
  return n;
}

/** Where the ants dig now: the cell, and which way they face it. */
export function faceOf(nest: Nest, p: Project | null): { x: number; y: number; dir: number } | null {
  if (p === null) return null;
  if (p.kind === "tunnel") {
    if (p.left <= 0) return null;
    const dir = Math.cos(p.angle) >= 0 ? 1 : -1;
    return { x: p.x, y: p.y, dir: p.up ? 0 : dir };
  }
  if (p.kind === "fill") {
    const group = p.groups[0];
    if (group === undefined) return null;
    return { x: xOf(group[0]), y: yOf(group[0]), dir: 0 };
  }
  const room = nest.rooms[p.room];
  const x = p.cols[0];
  if (room === undefined || x === undefined) return null;
  return { x, y: room.floor, dir: p.cols.length > 1 ? Math.sign(p.cols[1] - x) : 1 };
}
