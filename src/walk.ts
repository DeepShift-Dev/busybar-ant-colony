// Where the ants can walk, and the places they walk to, on the screen in view (view.ts): the floors of the tunnels
// and chambers, the grass along the top (over the heaps of soil) on the top level, the entrances that join them, and
// the screen's edges where ants go out of sight: the grass and tunnels at its sides, and the shafts that go on down
// to the deep level (or up from it). Routes are the shortest way along the floors, within the screen.
//
// No device imports: tools/try_ants.ts runs this under Node.
import type { Colony } from "./colony.ts";
import { GRASS, type Project, type Role, TOPSOIL, VIEW_H, VIEW_W, W, at, faceOf, roomFloor, walkNeighbours, xOf, yOf } from "./nest.ts";
import { moundBase } from "./mound.ts";
import { type View, deep, left, local, shows, top, view } from "./view.ts";

/** What an ant needs to know about the ground to find its way. Worked out again only when the nest or view changes. */
export interface Ground {
  readonly colony: Colony;
  readonly view: View;
  /** Cells of the heaps of soil on the grass, which ants walk over. */
  readonly heaps: Set<number>;
  readonly entrances: Set<number>;
  /** Every floor cell on the screen below the grass, for ants that look round. */
  readonly floors: readonly number[];
  /** Where ants go out of sight and come in: the screen's edges, as cells an ant can stand on. */
  readonly exits: readonly number[];
  /** The floors of the chambers on the screen, by their job, without their low outer ends. */
  readonly roomFloors: Readonly<Record<Role, number[]>>;
  /** What it was worked out from: the nest's size, the soil on its heaps, and the view. */
  readonly key: string;
}

let cached: Ground | null = null;

export function groundOf(colony: Colony): Ground {
  const v = view();
  const key = `${colony.seed}:${colony.cells}:${colony.nest.heaps.join(",")}:${v.screen}:${v.level}`;
  if (cached !== null && cached.colony === colony && cached.key === key) return cached;
  const heaps = new Set<number>();
  for (const [x, y] of moundBase(colony, v.screen)) heaps.add(at(x, y));
  const x0 = left();
  const y0 = Math.max(TOPSOIL, top());
  const bits = colony.nest.walk.bits;
  const floors: number[] = [];
  for (let y = y0; y < top() + VIEW_H; y += 1) {
    for (let i = at(x0, y), end = i + VIEW_W; i < end; i += 1) if ((bits[i >> 3] & (1 << (i & 7))) !== 0) floors.push(i);
  }
  const roomFloors: Record<Role, number[]> = { queen: [], nursery: [], pantry: [], bedroom: [], cocoon: [], granary: [], midden: [] };
  for (const room of colony.nest.rooms) if (shows(room.x0, room.floor)) roomFloors[room.role].push(...roomFloor(room).slice(1, -1));
  cached = { colony, view: v, heaps, entrances: new Set(colony.nest.entrances), floors, exits: [], roomFloors, key };
  const g: Ground = { ...cached, exits: edgesOf(cached, floors) };
  cached = g;
  return g;
}

/** The screen's edges an ant can leave by: grass and floors at its sides, and shafts across its bottom or top. */
function edgesOf(g: Ground, floors: readonly number[]): number[] {
  const walk = g.colony.nest.walk;
  const x0 = left();
  const x1 = x0 + VIEW_W - 1;
  const bottom = top() + VIEW_H - 1;
  const list: number[] = [];
  if (!deep()) for (const x of [x0, x1]) list.push(at(x, grassRow(g, x)));
  for (const c of floors) {
    const x = xOf(c);
    const y = yOf(c);
    const side = (x === x0 && x > 0 && walk.has(c - 1)) || (x === x1 && x < W - 1 && walk.has(c + 1));
    const down = y === bottom && walk.has(c + W);
    const up = deep() && y === top() && walk.has(c - W);
    if (side || down || up) list.push(c);
  }
  return list;
}

/** The row an ant on the grass walks on at column x: on top of the heaps. */
export function grassRow(g: Ground, x: number): number {
  let y = GRASS;
  while (y > 0 && g.heaps.has(at(x, y))) y -= 1;
  return y;
}

export const onGrass = (cell: number): boolean => yOf(cell) <= GRASS;

/** Whether an ant may stand on a cell: the grass, or a floor of the nest. */
export const standable = (colony: Colony, cell: number): boolean => onGrass(cell) || colony.nest.walk.has(cell);

/** Where an ant can step from a cell, without leaving the screen. */
function stepsFrom(g: Ground, cell: number): number[] {
  const x = xOf(cell);
  if (onGrass(cell)) {
    const out: number[] = [];
    for (const nx of [x - 1, x + 1]) if (shows(nx, GRASS)) out.push(at(nx, grassRow(g, nx)));
    if (g.entrances.has(x) && g.colony.nest.walk.has(at(x, TOPSOIL))) out.push(at(x, TOPSOIL));
    return out;
  }
  const out = walkNeighbours(g.colony.nest, cell);
  // Off the screen: at its sides, or past its top or bottom row.
  const x0 = g.view.screen * VIEW_W;
  const y0 = g.view.level * VIEW_H;
  for (let k = out.length - 1; k >= 0; k -= 1) {
    const n = out[k];
    const nx = n % W;
    const ny = (n - nx) / W;
    if (nx < x0 || nx >= x0 + VIEW_W || ny < y0 || ny >= y0 + VIEW_H) out.splice(k, 1);
  }
  if (yOf(cell) === TOPSOIL && g.entrances.has(x)) out.push(at(x, grassRow(g, x)));
  return out;
}

/** Scratch space for route searches, one screen's worth, made once: where each cell was reached from, what is next. */
const NOT_SEEN = -2;
const came = new Int16Array(VIEW_W * VIEW_H);
const queue = new Int16Array(VIEW_W * VIEW_H);
const goal = new Uint8Array(VIEW_W * VIEW_H);

/** The shortest way on the screen from a cell to the nearest of some others, not counting the start; null when none. */
export function route(g: Ground, from: number, targets: readonly number[]): number[] | null {
  if (targets.length === 0 || local(from) < 0) return null;
  if (targets.indexOf(from) >= 0) return [];
  came.fill(NOT_SEEN);
  let any = false;
  for (const t of targets) {
    const k = local(t);
    if (k >= 0) {
      goal[k] = 1;
      any = true;
    }
  }
  if (!any) return null;
  came[local(from)] = -1;
  queue[0] = from;
  let found = -1;
  // Every step stays on the screen (stepsFrom), so a cell's number on it is quick to work out here.
  const x0 = g.view.screen * VIEW_W;
  const y0 = g.view.level * VIEW_H;
  for (let next = 0, end = 1; next < end && found < 0; next += 1) {
    const cell = queue[next];
    for (const n of stepsFrom(g, cell)) {
      const nx = n % W;
      const k = ((n - nx) / W - y0) * VIEW_W + nx - x0;
      if (came[k] !== NOT_SEEN) continue;
      came[k] = cell;
      if (goal[k] === 1) {
        found = n;
        break;
      }
      queue[end] = n;
      end += 1;
    }
  }
  for (const t of targets) {
    const k = local(t);
    if (k >= 0) goal[k] = 0;
  }
  if (found < 0) return null;
  const path: number[] = [];
  for (let c = found; c !== from; c = came[local(c)]) path.push(c);
  return path.reverse();
}

// ---------------------------------------------------------------- places on the screen

const onScreen = (cells: number[]): number[] => cells.filter((c) => local(c) >= 0);

/** The floor cells of every chamber on the screen with this job, without their low outer ends. */
export function floorsOf(colony: Colony, role: Role): number[] {
  return groundOf(colony).roomFloors[role];
}

/** The grass at the screen's sides, where foragers go out of sight (none on the deep level). */
export const grassEdges = (g: Ground): number[] => (deep() ? [] : [at(left(), grassRow(g, left())), at(left() + VIEW_W - 1, grassRow(g, left() + VIEW_W - 1))]);

/** Tunnel ends at the screen's edges, and shafts across its bottom or top: the tunnels go on out of sight. */
export const tunnelEdges = (g: Ground): number[] => g.exits.filter((c) => !onGrass(c));


/** Where a digger stands: the floor cell next to the soil it digs (or the old tunnel it fills), if on the screen. */
export function digSpot(colony: Colony, project: Project | null): number[] {
  const face = faceOf(colony.nest, project);
  if (face === null || project === null) return [];
  if (project.kind === "tunnel") return onScreen([at(project.x, project.y)]);
  if (project.kind === "fill") {
    const cell = project.groups[0]?.[0];
    if (cell === undefined) return [];
    return onScreen(walkNeighbours(colony.nest, cell).concat(colony.nest.walk.has(cell) ? [cell] : []));
  }
  const spots: number[] = [];
  for (const dx of [-1, 1, -2, 2]) {
    const x = face.x + dx;
    if (x >= 0 && x < W && colony.nest.walk.has(at(x, face.y))) spots.push(at(x, face.y));
  }
  return onScreen(spots);
}

/** The grass beside the heap of the entrance on the screen nearest a column, where diggers drop their soil. */
export function heapSpots(g: Ground, nearX: number): number[] {
  if (deep()) return [];
  let best = -1;
  for (const e of g.colony.nest.entrances) if (shows(e, GRASS) && (best < 0 || Math.abs(e - nearX) < Math.abs(best - nearX))) best = e;
  if (best < 0) return [];
  const spots: number[] = [];
  for (const dx of [-3, -2, 2, 3]) if (shows(best + dx, GRASS)) spots.push(at(best + dx, grassRow(g, best + dx)));
  return spots;
}

/** Where ants get up and go to bed on the screen: the bedrooms, or the queen's chamber while there is none. */
export function beds(colony: Colony): number[] {
  const cells = floorsOf(colony, "bedroom");
  if (cells.length > 0) return cells;
  return colony.nest.rooms.some((r) => r.role === "bedroom") ? [] : floorsOf(colony, "queen");
}

/** The grass on either side of a crumb of food lying at column x (three cells wide). */
export const crumbSides = (g: Ground, x: number): number[] => [x - 1, x + 3].filter((c) => shows(c, GRASS)).map((c) => at(c, grassRow(g, c)));

/** The floor beside the queen, where her eggs are fetched, if she is on the screen. */
export function queenSide(colony: Colony): number[] {
  const room = colony.nest.rooms.find((r) => r.role === "queen");
  if (room === undefined || !shows(room.x0, room.floor)) return [];
  const floor = roomFloor(room);
  return floor.slice(1, 3).concat(floor.slice(-3, -1));
}

/**
 * Where food is put on the screen: a seed (food kind 0) in a granary when the screen has one, anything else in the
 * pantries, or beside the queen while there is no pantry.
 */
export function pantry(colony: Colony, kind = -1): number[] {
  if (kind === 0) {
    const seeds = floorsOf(colony, "granary");
    if (seeds.length > 0) return seeds;
  }
  const cells = floorsOf(colony, "pantry");
  if (cells.length > 0) return cells;
  return colony.nest.rooms.some((r) => r.role === "pantry") ? [] : queenSide(colony);
}
