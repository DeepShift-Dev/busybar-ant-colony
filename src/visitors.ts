// Rare visitors to the scene: a beetle walking through on the grass, a short rain shower, a leaf blowing in, a
// butterfly (a moth at night). One comes about six times in a day of watching at the natural pace (two or three an
// hour at the quick and rapid ones): often enough to be seen, not so often that it stops being a find. The ants keep
// inside while a beetle is about or rain falls, and a leaf that lands is food they carry in.
//
// Where a visitor is follows from the time alone: a slow frame, the time-lapse or the "New colony?" card in between
// changes nothing. Nothing about visitors is saved; each launch starts a new wait. The rain is an animation the BUSY
// Bar plays by itself (tools/make_art.py); everything else is a few pixels drawn over the ants.
//
// No device imports: tests/visitors.test.ts runs this under Node.
import type { SkyTime } from "./front.ts";
import { GRASS, VIEW_W } from "./nest.ts";
import { type Random, pick, uniform } from "./random.ts";

/** A visitor crosses the screen in view: its columns and cells are the screen's own (72 a row), not the ground's. */
const W = VIEW_W;
const at = (x: number, y: number): number => y * VIEW_W + x;

export type VisitorKind = "beetle" | "rain" | "leaf" | "butterfly";

/** How long to wait for the next visitor, in minutes, at the natural pace and the quick one. */
const WAIT_MIN = { natural: [30, 150], quick: [10, 30] } as const;
/** How likely each kind is (never the same kind twice running). */
const WEIGHT: Record<VisitorKind, number> = { beetle: 3, butterfly: 3, leaf: 2, rain: 2 };

/** The beetle: a step every this many ms, and a stop on the way. */
const BEETLE_STEP_MS = 450;
const BEETLE_STOP_MS = 2600;
const BEETLE_LONG = 4;
/** The rain: clouds gather, rain falls, the sky clears. The ants come out again once it has stopped. */
const GATHER_MS = 4000;
const RAIN_MS = 32000;
const CLEAR_MS = 6000;
/** The leaf drifts a column every this many ms. */
const LEAF_STEP_MS = 260;
/** The butterfly flies a column every this many ms, its wings beat every FLAP_MS, and it may rest on a flower. */
const FLY_STEP_MS = 200;
const FLAP_MS = 160;
const REST_MS = 5000;
const REST_FLAP_MS = 600;
/** The flowers of the sky animation (tools/make_art.py), on row 1. */
export const FLOWER_X: readonly number[] = [9, 27, 55, 66];

/**
 * The visitors' colors, as #RRGGBB: each kind's, the leaf's as the food it becomes (picture.ts, FOODS). The beetle's
 * shell is a dark metallic green with a bright sheen, so it shows against the night sky too.
 */
const BEETLE = { head: "#1A1816", body: "#2B2621", leg: "#5A4E40", shell: "#2A4038", sheen: "#8CC0A8" } as const;
const LEAF = ["#4CA83A", "#8AD860"] as const;
const WINGS = ["#FFE45C", "#F4F2EC", "#FF9F43"] as const;
const BODY = "#3A2A1A";
const MOTH = { wings: "#CFC6AE", body: "#7A705E" } as const;
/** Every color a visitor can have, for a palette made once. */
export const VISITOR_COLORS: readonly string[] = [...Object.values(BEETLE), ...LEAF, ...WINGS, BODY, MOTH.wings, MOTH.body];

export interface Visitor {
  readonly kind: VisitorKind;
  /** When it comes and goes, in ms since 1970. */
  readonly start: number;
  readonly end: number;
  /** 1: from the left, going right; -1: from the right. */
  readonly dir: 1 | -1;
  /** It came at night: a moth instead of a butterfly, darker rain. */
  readonly night: boolean;
  /** The butterfly's wings: an index into WINGS. */
  readonly wings: number;
  /** The beetle's stop, or the flower the butterfly rests on: a column, or -1 for none. */
  readonly stopAt: number;
  /** The leaf lands here, as food three cells wide from this column; -1: it blows on through. */
  readonly landX: number;
}

/** What a visitor shows at one moment, and what it means for the ants. */
export interface Scene {
  /** Cells of the front display and their colors, drawn over the ants. */
  readonly cells: readonly number[];
  readonly colors: readonly string[];
  /** The beetle's column, for the ants near it; null for the other visitors. */
  readonly x: number | null;
  /** How overcast the sky is: 0 (clear) to 3. */
  readonly clouds: number;
  readonly raining: boolean;
  /** The ants keep inside: rain coming or falling, or a beetle about. */
  readonly inside: boolean;
  /** The leaf has landed: it is food on the grass now, and the visit is over. */
  readonly landed: boolean;
  readonly over: boolean;
  /** Changes whenever the picture does. */
  readonly key: string;
}

/** The wait for the next visitor, in ms. */
export function waitFor(rand: Random, quick: boolean): number {
  const [low, high] = quick ? WAIT_MIN.quick : WAIT_MIN.natural;
  return uniform(rand, low, high) * 60000;
}

/** Where a beetle's head starts and how many steps it takes to cross, its whole body in and out of sight. */
const beetleFrom = (dir: 1 | -1): number => (dir > 0 ? -1 : W);
const BEETLE_STEPS = W + BEETLE_LONG;
/** Where the leaf and the butterfly come in. */
const edge = (dir: 1 | -1): number => (dir > 0 ? -2 : W + 1);
const CROSS_STEPS = W + 4;

function leafSteps(dir: 1 | -1, landX: number): number {
  return landX < 0 ? CROSS_STEPS : Math.abs(landX + 1 - edge(dir));
}

/**
 * A new visitor, of any kind but `last`. `landX` is where a leaf could land as food (or -1 where there is no room);
 * it decides which way the leaf comes from, so it drifts in across the grass.
 */
export function newVisitor(rand: Random, now: number, last: VisitorKind | null, sky: SkyTime, landX: number): Visitor {
  const kinds = (Object.keys(WEIGHT) as VisitorKind[]).filter((k) => k !== last);
  let roll = rand() * kinds.reduce((n, k) => n + WEIGHT[k], 0);
  const kind = kinds.find((k) => (roll -= WEIGHT[k]) <= 0) ?? kinds[0];
  let dir: 1 | -1 = rand() < 0.5 ? 1 : -1;
  const night = sky === "night";
  const wings = Math.floor(rand() * WINGS.length) % WINGS.length;
  let stopAt = -1;
  let lasts = 0;
  if (kind === "beetle") {
    stopAt = Math.floor(uniform(rand, 20, W - 20));
    lasts = BEETLE_STEPS * BEETLE_STEP_MS + BEETLE_STOP_MS;
  } else if (kind === "rain") {
    lasts = GATHER_MS + RAIN_MS + CLEAR_MS;
  } else if (kind === "leaf") {
    // From the far side, so it drifts a good way before it lands.
    if (landX >= 0) dir = landX + 1 < W / 2 ? -1 : 1;
    lasts = leafSteps(dir, landX) * LEAF_STEP_MS;
  } else {
    stopAt = rand() < 0.6 ? pick(rand, FLOWER_X) : -1;
    lasts = CROSS_STEPS * FLY_STEP_MS + (stopAt >= 0 ? REST_MS : 0);
  }
  return { kind, start: now, end: now + lasts, dir, night, wings, stopAt, landX: kind === "leaf" ? landX : -1 };
}

/** Collects a visitor's pixels, leaving out those off the display or below the grass. */
class Pixels {
  readonly cells: number[] = [];
  readonly colors: string[] = [];
  put(x: number, y: number, color: string): void {
    if (x < 0 || x >= W || y < 0 || y > GRASS) return;
    this.cells.push(at(x, y));
    this.colors.push(color);
  }
}

const NONE = { x: null, clouds: 0, raining: false, inside: false, landed: false };

/**
 * What a visitor shows at `now`. `row(x)` is the row the grass (or a heap of soil on it) is walked on at column x:
 * the beetle walks there, as the ants do.
 */
export function sceneOf(v: Visitor, now: number, row: (x: number) => number): Scene {
  const t = Math.max(0, now - v.start);
  const over = now >= v.end;
  const px = new Pixels();
  if (v.kind === "rain") {
    const left = v.end - now;
    const clouds = over ? 0 : Math.max(1, t < GATHER_MS ? Math.ceil((t / GATHER_MS) * 3) : left < CLEAR_MS ? Math.ceil((left / CLEAR_MS) * 3) : 3);
    const raining = t >= GATHER_MS && t < GATHER_MS + RAIN_MS;
    const inside = !over && t < GATHER_MS + RAIN_MS + 2000;
    return { ...px, ...NONE, clouds, raining, inside, over, key: `rain|${clouds}|${raining}|${over}` };
  }
  if (v.kind === "beetle") {
    // It walks up to its stop, waits there a moment, and walks on.
    const from = beetleFrom(v.dir);
    const toStop = Math.abs(v.stopAt - from);
    const walked = t / BEETLE_STEP_MS;
    const steps = Math.min(BEETLE_STEPS, walked < toStop ? Math.floor(walked) : Math.max(toStop, Math.floor((t - BEETLE_STOP_MS) / BEETLE_STEP_MS)));
    const head = from + v.dir * steps;
    // Head in front, then three cells of body with their legs stepping; the shell over them, lit at its top right.
    const r = row(Math.max(0, Math.min(W - 1, head)));
    px.put(head, r, BEETLE.head);
    for (let k = 1; k < BEETLE_LONG; k += 1) {
      const x = head - v.dir * k;
      const y = row(Math.max(0, Math.min(W - 1, x)));
      px.put(x, y, (k + steps) % 2 === 0 ? BEETLE.leg : BEETLE.body);
      const right = v.dir > 0 ? k === 1 : k === BEETLE_LONG - 1;
      px.put(x, y - 1, right ? BEETLE.sheen : BEETLE.shell);
    }
    const x = over ? null : head - v.dir;
    return { ...px, ...NONE, x, inside: !over, over, key: `beetle|${steps}|${over}` };
  }
  if (v.kind === "leaf") {
    const total = leafSteps(v.dir, v.landX);
    const steps = Math.min(total, Math.floor(t / LEAF_STEP_MS));
    const x = edge(v.dir) + v.dir * steps;
    const landed = v.landX >= 0 && steps >= total;
    if (!landed) {
      // It drifts along the top of the sky, where nothing else is green, and comes down by the grass tips only near
      // its spot (or bobs along without landing); and it tips this way and that as it goes.
      const done = steps / total;
      const y = v.landX < 0 ? (Math.floor(steps / 8) % 3 === 2 ? 1 : 0) : done < 0.75 ? 0 : done < 0.94 ? 1 : GRASS;
      const tipped = Math.floor(steps / 2) % 2 === 1;
      px.put(x, y, LEAF[0]);
      px.put(x + v.dir, tipped && y > 0 ? y - 1 : y, LEAF[1]);
    }
    return { ...px, ...NONE, landed, over: over || landed, key: `leaf|${steps}|${landed}` };
  }
  // The butterfly flies across, bobbing, its wings open (beside its body) and shut (a stroke over it, or under it on
  // the top row); it may rest a while on top of a flower, its wings opening and shutting slowly.
  const from = edge(v.dir);
  const toRest = v.stopAt >= 0 ? Math.abs(v.stopAt - from) : CROSS_STEPS;
  const flown = t / FLY_STEP_MS;
  const resting = v.stopAt >= 0 && flown >= toRest && t < toRest * FLY_STEP_MS + REST_MS;
  const steps = Math.min(CROSS_STEPS, flown < toRest ? Math.floor(flown) : resting ? toRest : Math.floor((t - (v.stopAt >= 0 ? REST_MS : 0)) / FLY_STEP_MS));
  const x = from + v.dir * steps;
  const y = resting ? 0 : Math.sin(steps * 0.7) > 0.2 ? 0 : 1;
  const open = Math.floor(t / (resting ? REST_FLAP_MS : FLAP_MS)) % 2 === 0;
  const wing = v.night ? MOTH.wings : WINGS[v.wings];
  if (!over) {
    px.put(x, y, v.night ? MOTH.body : BODY);
    if (open) {
      px.put(x - 1, y, wing);
      px.put(x + 1, y, wing);
    } else if (!resting) px.put(x, y === 0 ? 1 : 0, wing);
  }
  return { ...px, ...NONE, over, key: `fly|${x}|${y}|${open}|${over}` };
}

/** A line for the back display while a visitor is here. */
export function noteOf(v: Visitor): string {
  if (v.kind === "beetle") return "A beetle is passing by";
  if (v.kind === "rain") return "Rain: the ants stay inside";
  if (v.kind === "leaf") return v.landX >= 0 ? "A leaf is blowing in" : "A leaf blows past";
  return v.night ? "A moth is visiting" : "A butterfly is visiting";
}
