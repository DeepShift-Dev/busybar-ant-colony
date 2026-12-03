// The colony: its nest, its people and its food, and how they change with time. The colony lives on whether the
// app is open or not: when the app starts, `advance` catches it up for the time it was away.
//
//   The queen lays eggs; eggs become larvae, larvae pupae, pupae workers, in about a week. Workers bring food in
//   and live about a month (the colony's life runs twice as fast as its days are counted). The queen lays more when there is food and room, so a fed colony grows faster.
//   When the colony needs more room than it has, the workers dig: a tunnel that branches off, sinks to the depth
//   it wants and opens into the chamber the colony is short of (a nursery, a pantry, a bedroom), now and then a
//   new entrance, and once the colony is grown up, an old chamber filled in so a new one can be dug elsewhere.
//
// No device imports: tools/grow.ts runs this under Node to try the colony's growth over weeks.
import { H, HOME, LEVELS, type Nest, type Project, type Role, ROLES, type Room, SCREENS, type Stones, VIEW_H, VIEW_W, W, digOne, emptyNest, faceOf, found, size as countOpen, stones } from "./nest.ts";
import { type Toward, branch, breakout, fillable } from "./plan.ts";
import { type Random, chance, pick, randomOf } from "./random.ts";

export const DAY_MIN = 1440;
/**
 * The colony never catches up more than this many days at once (the rest of a longer absence is not run: the colony
 * waits). Opening the app runs the days first, and a big colony's day takes the BUSY Bar about a second, mostly the
 * ants planning tunnels: a week keeps the wait to a few seconds (chosen in a play-test, Dec 2; it was 60 days).
 */
export const MAX_CATCH_UP_DAYS = 7;
/**
 * Day records kept at most (about three months of them, then thinned: the first day and every other day of the oldest):
 * more than the time-lapse has pictures (36), and each takes memory on the BUSY Bar (200 were too many for a fully
 * grown colony, Nov 29; 120 left too little room, Dec 1).
 */
export const MAX_RECORDS = 90;

/** Thins a colony's day records to MAX_RECORDS, keeping the first: the oldest go first, every other one. */
function thin(days: DayRecord[]): void {
  while (days.length > MAX_RECORDS) days.splice(1 + (days.length % (MAX_RECORDS / 2)), 1);
}

/** What the colony was like at the end of each day: for the back display's chart and the time-lapse. */
export interface DayRecord {
  /** The day of the colony's life it is for, from 0. */
  readonly day: number;
  readonly ants: number;
  readonly young: number;
  readonly food: number;
  readonly size: number;
}

export interface Colony {
  readonly seed: number;
  readonly rng: { state: number };
  /** The colony's own age in minutes. It runs 24 times faster with "Pace: Quick". */
  age: number;
  /** The BUSY Bar's clock (ms since 1970) the colony is up to. */
  at: number;
  readonly nest: Nest;
  readonly stone: Stones;
  project: Project | null;
  /** Toward the next piece dug, in pieces; and minutes before the ants look for somewhere to dig again. */
  progress: number;
  wait: number;
  /** Minutes until an old chamber may be filled in, once the colony has grown up. */
  renew: number;
  workers: number;
  eggs: number;
  larvae: number;
  pupae: number;
  food: number;
  /** Food dropped on the grass that the ants have not carried in yet, in bites. */
  dropped: number;
  readonly days: DayRecord[];
  /** The nest's size in cells, kept up to date as it is dug. */
  cells: number;
}

/**
 * A new colony's head start (a play-test asked for one): it has dug for this many colony days already when it first
 * shows, so there are tunnels to watch at once, but its day counter still starts at Day 1.
 */
export const HEAD_START_DAYS = 5;

/**
 * A new colony from a seed: a queen, a handful of workers, a few eggs, an entrance and the queen's chamber, and
 * `headStart` colony days of digging done (none for the tests' colonies). Those days count as its first: everything
 * dug in them is dated Day 1, and its records start again there. Five young days take the BUSY Bar well under a second.
 */
export function newColony(seed: number, now: number, headStart = 0): Colony {
  const rng = { state: seed | 0 };
  const rand = randomOf(rng);
  const stone = stones(seed);
  const nest = found(rand, stone);
  const colony: Colony = {
    seed,
    rng,
    age: 0,
    at: now,
    nest,
    stone,
    project: null,
    progress: 0,
    wait: 0,
    renew: 9 * DAY_MIN,
    workers: 5,
    eggs: 5,
    larvae: 3,
    pupae: 2,
    food: 5,
    dropped: 0,
    days: [],
    cells: countOpen(nest),
  };
  if (headStart > 0) {
    run(colony, headStart * DAY_MIN);
    colony.age = 0;
    const dug = colony.nest.dug;
    for (let i = 0; i < dug.length; i += 1) if (dug[i] > 0) dug[i] = 0;
    colony.nest.packed.forEach((_, i) => colony.nest.packed.set(i, 0));
    colony.days.length = 0;
  }
  colony.days.push(record(colony));
  return colony;
}

export const day = (colony: Colony): number => Math.floor(colony.age / DAY_MIN);
export const young = (colony: Colony): number => colony.eggs + colony.larvae + colony.pupae;

function record(colony: Colony): DayRecord {
  return { day: day(colony), ants: Math.floor(colony.workers), young: Math.floor(young(colony)), food: Math.floor(colony.food), size: colony.cells };
}

/**
 * The colony's life in numbers, with rates a day of its life. Its life runs LIFE_SPEED times as fast as its days are
 * counted (a play-test asked for a colony that grows faster): a colony grows from 5 workers to about 25 in a week and 60
 * in three, and a colony fed once a day grows about twice as fast at first. How big it gets is unchanged: more are
 * born, and each lives fewer days.
 */
export const LIFE_SPEED = 2;

const LIFE = {
  /** Cells of nest wanted: a base, so much an ant, and less for each egg or larva or pupa. */
  roomBase: 34,
  roomPerAnt: 3,
  roomPerYoung: 0.4,
  /** Eggs a day: a few, more with more workers to feed the queen, at most so many. */
  layBase: 0.8,
  layPerWorker: 0.22,
  layMost: 9,
  /** Days in each stage: egg, larva (twice as long when hungry), pupa; and a worker's mean life. */
  eggDays: 2,
  larvaDays: 3,
  pupaDays: 2,
  workerDays: 60,
  /** Bites of food foraged a day (a base and so much a worker), and eaten by each worker and larva. */
  foodBase: 0.6,
  foodPerWorker: 0.1,
  eatenPerWorker: 0.06,
  eatenPerLarva: 0.25,
  /** Bites a pantry cell holds, and the colony holds without a pantry. */
  pantryPerCell: 2.5,
  pantryBase: 8,
} as const;

/** Room the colony wants for its ants and young, in cells. */
export function needed(colony: Colony): number {
  return LIFE.roomBase + LIFE.roomPerAnt * (colony.workers + LIFE.roomPerYoung * young(colony));
}

/** How many cells of floor each kind of chamber has, all counted in one look at the chambers. */
function floorsOf(colony: Colony): Record<Role, number> {
  const f: Record<Role, number> = { queen: 0, nursery: 0, pantry: 0, bedroom: 0, cocoon: 0, granary: 0, midden: 0 };
  const rooms = colony.nest.rooms;
  for (let r = 0; r < rooms.length; r += 1) f[rooms[r].role] += rooms[r].x1 - rooms[r].x0 + 1;
  return f;
}

/** Workers a colony has before it digs each later kind of chamber: a young colony keeps to the first four. */
const ROOMS_FROM: Partial<Record<Role, number>> = { cocoon: 14, midden: 24, granary: 32 };

/** The kinds of chamber the colony is short of, most wanted first. */
export function shortOf(colony: Colony): Role[] {
  // With a cocoon room the nurseries keep the eggs and grubs, and the cocoons go there; with a granary, the seeds.
  const f = floorsOf(colony);
  const cocoons = f.cocoon > 0;
  const grubs = cocoons ? colony.eggs + colony.larvae : young(colony);
  const want: [Role, number][] = [
    ["nursery", grubs / (f.nursery * 1.6 + 4)],
    ["pantry", (colony.food * 0.6 + 4) / (f.pantry * 1.6 + 3)],
    ["bedroom", (colony.workers * 0.45) / (f.bedroom * 0.9 + 2)],
    ["cocoon", (colony.pupae + 2) / (f.cocoon * 1.2 + 2)],
    ["granary", (colony.food * 0.4 + 2) / (f.granary * 1.6 + 2)],
    ["midden", (colony.workers * 0.08) / (f.midden + 2)],
  ];
  return want
    .filter(([role, ratio]) => ratio > 0.8 && colony.workers >= (ROOMS_FROM[role] ?? 0))
    .sort((a, b) => b[1] - a[1])
    .map(([role]) => role);
}

/** Bites of food the pantries and granaries hold at most. */
function pantryRoom(colony: Colony): number {
  const f = floorsOf(colony);
  return LIFE.pantryBase + (f.pantry + f.granary) * LIFE.pantryPerCell;
}

/** What happened in one stretch of time: what the live view needs to know. */
export interface Changes {
  /** Cells were dug or filled in. */
  nest: boolean;
}

/**
 * Runs the colony on by `minutes` of its own time, in steps of at most half an hour. The pantry's room is worked out
 * again only after a step that changed the chambers (one adds or takes away at most one; Dec 2, for the BUSY Bar).
 */
export function run(colony: Colony, minutes: number): Changes {
  const changes: Changes = { nest: false };
  const rand = randomOf(colony.rng);
  let rooms = colony.nest.rooms.length;
  let pantry = pantryRoom(colony);
  let left = minutes;
  while (left > 1e-6) {
    const dt = Math.min(30, left);
    left -= dt;
    step(colony, dt, rand, changes, pantry);
    if (colony.nest.rooms.length !== rooms) {
      rooms = colony.nest.rooms.length;
      pantry = pantryRoom(colony);
    }
  }
  return changes;
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

function step(colony: Colony, dt: number, rand: Random, changes: Changes, pantry: number): void {
  const d = (dt / DAY_MIN) * LIFE_SPEED;
  const before = day(colony);
  const room = colony.cells;
  const need = needed(colony);
  const crowded = clamp((room * 1.3 - need) / (room * 0.6), 0, 1);
  const fed = clamp(colony.food / (3 + 0.25 * colony.workers), 0, 1);

  // Food dropped on the grass is carried in over a few hours when nobody watches.
  if (colony.dropped > 0) {
    const carried = Math.min(colony.dropped, dt / 20);
    colony.dropped -= carried;
    colony.food += carried;
  }

  // The queen lays more with more workers to feed her, when there is food and room.
  const lay = Math.min(LIFE.layMost, LIFE.layBase + LIFE.layPerWorker * colony.workers) * (0.35 + 0.65 * fed) * crowded;
  const hatch = (colony.eggs * d) / LIFE.eggDays;
  const pupate = (colony.larvae * d) / (fed > 0.2 ? LIFE.larvaDays : 2 * LIFE.larvaDays);
  const emerge = (colony.pupae * d) / LIFE.pupaDays;
  const die = (colony.workers * d) / LIFE.workerDays;
  colony.eggs += lay * d - hatch;
  colony.larvae += hatch - pupate;
  colony.pupae += pupate - emerge;
  colony.workers = Math.max(3, colony.workers + emerge - die);
  const income = (LIFE.foodBase + LIFE.foodPerWorker * colony.workers) * d;
  const eaten = (LIFE.eatenPerWorker * colony.workers + LIFE.eatenPerLarva * colony.larvae) * d;
  colony.food = clamp(colony.food + income - eaten, 0, pantry);

  dig(colony, dt, rand, changes);

  colony.age += dt;
  if (day(colony) > before) colony.days.push(record(colony));
  // A long life keeps its first day and every other day of its oldest records, so the record stays small.
  thin(colony.days);
}

/** Minutes one digger takes for a piece: more workers dig faster. A small colony digs a piece in about ten minutes. */
const MINUTES_PER_PIECE = 18;
/** Pieces a day while the colony has room enough. */
const SLOW_PIECES_A_DAY = 4;

function dig(colony: Colony, dt: number, rand: Random, changes: Changes): void {
  const nest = colony.nest;
  if (colony.wait > 0) colony.wait = Math.max(0, colony.wait - dt);
  if (colony.renew > 0) colony.renew = Math.max(0, colony.renew - dt);
  const short = colony.cells < needed(colony) * 1.1;
  if (colony.project === null) {
    if (colony.wait > 0) return;
    // Grown up and out of room: now and then an old chamber is filled in, so another can be dug elsewhere.
    if (colony.renew === 0 && colony.workers > 35 && colony.cells > 200) {
      colony.project = fillable(nest, rand);
      colony.renew = (3 + rand() * 5) * DAY_MIN;
    }
    if (colony.project === null && (short || colony.progress >= 1)) colony.project = choose(colony, rand);
    if (colony.project === null) {
      if (short || colony.progress >= 1) {
        colony.progress = 0;
        colony.wait = 6 * 60;
      }
      // Slowly, toward the next piece, even with nothing chosen yet.
      colony.progress += (dt * SLOW_PIECES_A_DAY) / DAY_MIN;
      return;
    }
  }
  // Short of room (or heading for a new screen), all the diggers dig; otherwise a few pieces a day, so the nest keeps
  // changing.
  const diggers = 1 + 0.12 * colony.workers;
  const busy = short || colony.project?.kind === "fill" || (colony.project?.kind === "tunnel" && colony.project.reach === true);
  const rate = busy ? diggers / MINUTES_PER_PIECE : SLOW_PIECES_A_DAY / DAY_MIN;
  colony.progress += dt * rate;
  while (colony.progress >= 1 && colony.project !== null) {
    colony.progress -= 1;
    const project = colony.project;
    const face = faceOf(nest, project);
    const result = digOne(nest, colony.stone, project, day(colony), rand);
    if (result.dug) {
      changes.nest = true;
      colony.cells += result.grew;
      // Dug soil goes up the nearest entrance and onto its heap.
      if (project.kind !== "fill" && face !== null) colony.nest.heaps[nearestEntrance(nest, face.x)] += 1;
    }
    if (result.done) {
      if (project.kind === "fill" && project.room >= 0) {
        nest.rooms.splice(project.room, 1);
        changes.nest = true;
      }
      colony.project = result.then;
    }
  }
}

export function nearestEntrance(nest: Nest, x: number): number {
  let best = 0;
  nest.entrances.forEach((e, i) => {
    if (Math.abs(e - x) < Math.abs(nest.entrances[best] - x)) best = i;
  });
  return best;
}

/** What to dig next: a new entrance once the colony is big enough, otherwise a tunnel to the chamber it needs. */
function choose(colony: Colony, rand: Random): Project | null {
  const nest = colony.nest;
  const entrances = nest.entrances.length;
  // A second entrance at 20 workers, then one more for every DOOR_PER workers, up to MOST_DOORS: a wide nest gets ways
  // out along it.
  if ((entrances < 2 && colony.workers >= 20) || entrances < Math.min(MOST_DOORS, 1 + Math.floor(colony.workers / DOOR_PER))) {
    if (chance(rand, 0.5)) {
      const up = breakout(nest, colony.stone, rand);
      if (up !== null) return up;
    }
  }
  const short = shortOf(colony);
  const room: Role | undefined = short.length > 0 && chance(rand, 0.85) ? short[0] : undefined;
  const exits = colony.workers >= 35 && chance(rand, 0.35);
  // A big colony heads now and then for a screen it has not reached yet, so a grown nest fills the whole ground.
  const toward = colony.workers >= REACH_FROM && chance(rand, REACH_CHANCE) ? unreached(nest, rand) : null;
  return branch(nest, colony.stone, rand, room, exits, deepChance(colony), toward);
}

/** Workers from which a colony heads for screens it has not reached, and how often a new tunnel does. */
const REACH_FROM = 80;
const REACH_CHANCE = 0.5;
/** Floor cells a screen needs to count as reached. */
export const REACHED_CELLS = 15;

/** Set bits in each byte value, for counting floor cells a byte at a time. */
const BITS_IN = new Uint8Array(256);
for (let v = 1; v < 256; v += 1) BITS_IN[v] = (v & 1) + BITS_IN[v >> 1];

/**
 * Floor cells on each of the eight screens, top level first, left to right. A byte of the floor's bits never crosses
 * a row or a screen (a row is 36 bytes, a screen 9), so it is counted a byte at a time: on the BUSY Bar, a bit at a
 * time took a good part of a second (Dec 2). The same counts as before.
 */
export function floorsByScreen(nest: Nest): number[] {
  const counts = new Array<number>(SCREENS * LEVELS).fill(0);
  const bits = nest.walk.bits;
  const rowBytes = W / 8;
  const screenBytes = VIEW_W / 8;
  for (let b = 0; b < bits.length; b += 1) {
    const v = bits[b];
    if (v === 0) continue;
    const col = b % rowBytes;
    const y = (b - col) / rowBytes;
    counts[(y >= VIEW_H ? SCREENS : 0) + ((col / screenBytes) | 0)] += BITS_IN[v];
  }
  return counts;
}

/** Whether the colony has spread over all eight screens. */
export function fullyGrown(colony: Colony): boolean {
  return floorsByScreen(colony.nest).every((n) => n >= REACHED_CELLS);
}

/** A screen not reached yet that lies next to one that is (along, or below or above), as a place to head for. */
function unreached(nest: Nest, rand: Random): Toward | null {
  const counts = floorsByScreen(nest);
  const reached = (s: number, level: number): boolean => s >= 0 && s < SCREENS && counts[level * SCREENS + s] >= REACHED_CELLS;
  const places: Toward[] = [];
  for (let level = 0; level < LEVELS; level += 1) {
    for (let s = 0; s < SCREENS; s += 1) {
      if (reached(s, level)) continue;
      if (reached(s - 1, level) || reached(s + 1, level) || reached(s, 1 - level)) places.push({ x: s * VIEW_W + VIEW_W / 2, deep: level > 0 });
    }
  }
  return places.length > 0 ? pick(rand, places) : null;
}

/** Workers for each entrance the colony wants, and the most it digs (about two a screen). */
const DOOR_PER = 45;
const MOST_DOORS = 8;

/** The chance a new tunnel heads for the deep level: none for a young colony, then more as it grows. */
export function deepChance(colony: Colony): number {
  return Math.max(0, Math.min(0.45, (colony.workers - 35) / 120));
}

/**
 * The colony minutes the colony is owed at `now` on the BUSY Bar's clock, at `pace` colony minutes per real
 * minute. A clock set backwards owes nothing, and an absence longer than MAX_CATCH_UP_DAYS is forgiven beyond
 * that: in both cases the colony's clock is moved to match.
 */
export function owed(colony: Colony, now: number, pace: number): number {
  if (now <= colony.at) {
    colony.at = now;
    return 0;
  }
  const most = (MAX_CATCH_UP_DAYS * DAY_MIN * 60000) / pace;
  if (now - colony.at > most) colony.at = now - most;
  return ((now - colony.at) / 60000) * pace;
}

/** Runs the colony on by `minutes` of its own time and moves its clock on to match. */
export function advance(colony: Colony, minutes: number, pace: number): Changes {
  colony.at += (minutes / pace) * 60000;
  return run(colony, minutes);
}

/** Catches the colony up to `now` in one go. */
export function catchUp(colony: Colony, now: number, pace: number): Changes {
  const changes = advance(colony, owed(colony, now, pace), pace);
  colony.at = now;
  return changes;
}

/** One bite of food the person dropped reached the pantry while they watched. */
export function carriedIn(colony: Colony): void {
  colony.food += 1;
}

// ---------------------------------------------------------------- saving

const DIGITS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const two = (n: number): string => DIGITS[(n >> 6) & 63] + DIGITS[n & 63];
const fromTwo = (s: string, i: number): number => (DIGITS.indexOf(s[i]) << 6) | DIGITS.indexOf(s[i + 1]);
const three = (n: number): string => DIGITS[(n >> 12) & 63] + two(n & 4095);
const fromThree = (s: string, i: number): number => (DIGITS.indexOf(s[i]) << 12) | fromTwo(s, i + 1);

/** The saved form: 3 since chambers have seven kinds; 2 had four, on the same ground; 1 was one screen. */
const VERSION = 3;
/** Version 1's ground, one screen of the top level: its cells are moved onto the screen a colony starts on. */
const OLD_W = 72;
const OLD_H = 16;
/** The latest day a cell's digging is saved as (about five and a half years), and the bit that says it is floor. */
const LAST_DAY = 2047;
const FLOOR_BIT = 2048;

/**
 * The colony as text for localStorage: a few KiB. The open cells go row by row as runs: where a run starts (three
 * letters) and how long it is (two), then two letters a cell for the day it was dug and whether it is floor. Built a
 * row at a time, with no lists of numbers: one long string added to again and again, or thousands of little ones,
 * takes far more memory on the BUSY Bar.
 */
export function encode(colony: Colony): string {
  const nest = colony.nest;
  const dug = nest.dug;
  const bits = nest.walk.bits;
  const rows: string[] = [];
  for (let y = 0; y < H; y += 1) {
    let row = "";
    let run = "";
    let from = -1;
    for (let i = y * W, end = i + W; i <= end; i += 1) {
      if (i < end && dug[i] >= 0) {
        if (from < 0) from = i;
        run += two(Math.min(LAST_DAY, dug[i]) | ((bits[i >> 3] & (1 << (i & 7))) !== 0 ? FLOOR_BIT : 0));
      } else if (from >= 0) {
        row += three(from) + two(i - from) + run;
        run = "";
        from = -1;
      }
    }
    if (row !== "") rows.push(row);
  }
  const recent = day(colony) - 30;
  let packed = "";
  nest.packed.forEach((d, i) => {
    if (d > recent) packed += three(i) + two(Math.min(4095, d));
  });
  let days = "";
  for (const d of colony.days) days += three(d.day) + two(Math.min(4095, d.ants)) + two(Math.min(4095, d.young)) + two(Math.min(4095, d.food)) + three(d.size);
  const r = (n: number): number => Math.round(n * 1000) / 1000;
  const head = JSON.stringify({
    v: VERSION,
    seed: colony.seed,
    rng: colony.rng.state,
    age: r(colony.age),
    at: colony.at,
    project: colony.project,
    progress: r(colony.progress),
    wait: r(colony.wait),
    renew: r(colony.renew),
    n: [r(colony.workers), r(colony.eggs), r(colony.larvae), r(colony.pupae), r(colony.food), r(colony.dropped)],
    rooms: nest.rooms.map((room) => [room.x0, room.x1, room.floor, room.height, ROLES.indexOf(room.role)]),
    entrances: nest.entrances,
    heaps: nest.heaps,
  });
  // The long texts are letters and digits only, safe in JSON as they are: added to the text directly, so the BUSY
  // Bar never holds a second copy of them inside JSON.stringify.
  rows.push(`","packed":"${packed}","days":"${days}"}`);
  // One join: the head goes in front of the rows, so the BUSY Bar never holds a third copy of the whole text.
  rows.unshift(`${head.slice(0, -1)},"cells":"`);
  return rows.join("");
}

/** A day record is twelve letters: its day, ants, young, food and the nest's size. */
const RECORD = 12;

function recordsOf(text: string): DayRecord[] | null {
  if (text.length === 0 || text.length % RECORD !== 0) return null;
  const list: DayRecord[] = [];
  for (let k = 0; k < text.length; k += RECORD) {
    list.push({ day: fromThree(text, k), ants: fromTwo(text, k + 3), young: fromTwo(text, k + 5), food: fromTwo(text, k + 7), size: fromThree(text, k + 9) });
  }
  return list.some((d) => d.day < 0 || d.size < 0) ? null : list;
}

const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isList = (v: unknown, length: number): v is number[] => Array.isArray(v) && v.length === length && v.every(isNumber);

/**
 * A colony saved before chambers had more kinds than four (Nov 29) gets one each of the later kinds from chambers it
 * has spare (never its last of a kind): a nursery becomes a cocoon room, a pantry a granary, and the smallest bedroom
 * on the top level a rubbish room. Once a colony has the kind, nothing changes.
 */
function retrofit(nest: Nest): void {
  const has = (role: Role): boolean => nest.rooms.some((r) => r.role === role);
  const spare = (role: Role, top: boolean): Room | undefined => {
    const all = nest.rooms.filter((r) => r.role === role);
    if (all.length < 2) return undefined;
    const fits = all.filter((r) => !top || r.floor < VIEW_H).sort((a, b) => a.x1 - a.x0 - (b.x1 - b.x0));
    return fits[0];
  };
  const turn = (from: Role, to: Role, top: boolean): void => {
    if (has(to)) return;
    const room = spare(from, top);
    if (room !== undefined) room.role = to;
  };
  turn("nursery", "cocoon", true);
  turn("pantry", "granary", false);
  turn("bedroom", "midden", true);
}

/** The colony back from text; null when the text is not a whole, sound colony this version can read. */
export function decode(text: string): Colony | null {
  let o: Record<string, unknown>;
  try {
    o = JSON.parse(text);
  } catch {
    return null;
  }
  if (o === null || typeof o !== "object" || (o.v !== 1 && o.v !== 2 && o.v !== VERSION)) return null;
  const old = o.v === 1;
  const { seed, rng, age, at: clock, progress, wait, renew, n, rooms, entrances, heaps, cells, packed, days, project } = o;
  if (!isNumber(seed) || !isNumber(rng) || !isNumber(age) || !isNumber(clock) || !isNumber(progress) || !isNumber(wait) || !isNumber(renew)) return null;
  if (!isList(n, 6)) return null;
  if (typeof cells !== "string" || typeof packed !== "string" || !Array.isArray(rooms)) return null;
  if (!Array.isArray(entrances) || entrances.length === 0 || !entrances.every(isNumber) || !isList(heaps, entrances.length)) return null;
  if (!rooms.every((r) => isList(r, 5))) return null;
  // Version 1 kept its day records as lists of numbers; version 2 as letters.
  let records: DayRecord[] | null = null;
  if (old && Array.isArray(days) && days.length > 0 && days.every((d) => isList(d, 5))) {
    records = (days as number[][]).map(([d, ants, youngs, foods, cellCount]) => ({ day: d, ants, young: youngs, food: foods, size: cellCount }));
  } else if (!old && typeof days === "string") records = recordsOf(days);
  if (records === null) return null;
  // Saved when more were kept: thinned at once.
  thin(records);
  if (project !== null && (typeof project !== "object" || !["tunnel", "room", "fill"].includes((project as { kind?: string }).kind ?? ""))) return null;
  const [workers, eggs, larvae, pupae, food, dropped] = n;
  if (!(workers > 0) || [eggs, larvae, pupae, food, dropped].some((v) => v < 0)) return null;

  const nest = emptyNest();
  const size = nest.dug.length;
  // Version 1 saved one screen: its cells, chambers and entrances move onto the screen a colony starts on.
  const shift = old ? HOME * VIEW_W : 0;
  const moved = (i: number): number => (old ? Math.floor(i / OLD_W) * W + (i % OLD_W) + shift : i);
  let open = 0;
  if (old) {
    for (let k = 0; k + 3 < cells.length; k += 4) {
      const head = fromTwo(cells, k);
      const raw = head & 2047;
      if (raw < 0 || raw >= OLD_W * OLD_H) return null;
      const i = moved(raw);
      nest.dug[i] = fromTwo(cells, k + 2);
      if (((head >> 11) & 1) === 1) nest.walk.add(i);
      open += 1;
    }
  } else {
    for (let k = 0; k + 4 < cells.length; ) {
      const from = fromThree(cells, k);
      const length = fromTwo(cells, k + 3);
      k += 5;
      if (from < 0 || length < 1 || from + length > size || k + 2 * length > cells.length) return null;
      for (let i = from; i < from + length; i += 1, k += 2) {
        const v = fromTwo(cells, k);
        nest.dug[i] = v & LAST_DAY;
        if ((v & FLOOR_BIT) !== 0) nest.walk.add(i);
        open += 1;
      }
    }
  }
  const width = old ? 4 : 5;
  for (let k = 0; k + width - 1 < packed.length; k += width) {
    const raw = old ? fromTwo(packed, k) : fromThree(packed, k);
    if (raw < 0 || raw >= (old ? OLD_W * OLD_H : size)) return null;
    nest.packed.set(moved(raw), fromTwo(packed, k + width - 2));
  }
  for (const [x0, x1, floor, height, role] of rooms as number[][]) {
    if (x0 < 0 || x1 >= W || x1 < x0 || floor < 0 || floor >= H || ROLES[role] === undefined) return null;
    nest.rooms.push({ x0: x0 + shift, x1: x1 + shift, floor, height, role: ROLES[role] });
  }
  if (entrances.some((x) => x < 0 || x >= W)) return null;
  nest.entrances.push(...entrances.map((x) => x + shift));
  nest.heaps.push(...heaps);
  // Saved before chambers had seven kinds (version 3).
  if (o.v !== VERSION) retrofit(nest);
  return {
    seed,
    rng: { state: rng },
    age,
    at: clock,
    nest,
    stone: stones(seed),
    // What version 1 was digging is in its own cell numbers: the ants choose again.
    project: old ? null : (project as Project | null),
    progress,
    wait,
    renew,
    workers,
    eggs,
    larvae,
    pupae,
    food,
    dropped,
    days: records,
    cells: open,
  };
}

