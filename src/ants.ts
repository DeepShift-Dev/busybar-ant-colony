// The ants on the move, on the screen in view (view.ts). Each is three pixels (head, middle, rear) walking the floors
// of the nest and the grass one cell at a time, with a job: digging at the end of a tunnel and carrying the soil up to
// the heap, going out over the screen's edge for food and coming back with it, fetching food the person dropped,
// taking eggs from the queen to a nursery, looking round, or going to bed. A job whose place is on another screen
// takes the ant out of sight over the screen's edge, and ants come in over the edges too: the ants in view are a
// sample of the colony, more where its nest is busier. While a visitor makes the grass unsafe (rain, a beetle:
// visitors.ts) they keep inside, and those up on the grass hurry home. They are drawn over the nest's picture as one more picture,
// the ant layer, made again whenever one of them takes a step (with a visitor drawn over them). Where they can walk is
// in walk.ts.
//
// No device imports: tools/try_ants.ts runs this under Node.
import { type Colony, carriedIn, day as dayOf } from "./colony.ts";
import { GRASS, TOPSOIL, VIEW_H, VIEW_W, W, at, xOf, yOf } from "./nest.ts";
import { EGG, FOODS, type Look, PUPA, Palette, SCRAP, xpm } from "./picture.ts";
import { type Random, chance, pick, uniform } from "./random.ts";
import { VISITOR_COLORS } from "./visitors.ts";
import { left, local, shows } from "./view.ts";
import { type Ground, beds, crumbSides, digSpot, floorsOf, grassEdges, groundOf, heapSpots, onGrass, pantry, queenSide, route, standable, tunnelEdges } from "./walk.ts";

export type Job = "dig" | "fill" | "forage" | "fetch" | "nurse" | "cocoon" | "tidy" | "wander" | "rest" | "shelter";

/** What an ant carries: a crumb of soil, an egg, a cocoon, a scrap for the rubbish room, or a bite of food (the kind's index in FOODS). */
export type Carry = "soil" | "egg" | "cocoon" | "scrap" | number;

export interface Ant {
  readonly id: number;
  /** Days old, for the back display. */
  readonly age: number;
  /** The cells it covers, head first; empty while it is out of sight. */
  trail: number[];
  /** Cells still to walk. */
  path: number[];
  carry: Carry | null;
  job: Job;
  /** How far through its job it is: each job's legs are numbered from 0. */
  stage: number;
  /** It finished its job and chooses a new one when its pause is over. */
  rethink: boolean;
  /** When it moves next, in ms since 1970. */
  next: number;
  /** Ms per step: each ant walks at its own pace. */
  readonly pace: number;
  /** While out of sight beyond the screen's edge (foraging): the cell it left by, else -1. */
  away: number;
  /** Little steps back and forth at the face, still to make, while digging. */
  wiggle: number;
  /** What it is doing, for the back display. */
  doing: string;
  /** It went to bed: the next update takes it away. */
  gone: boolean;
  /** It hurries home from the grass, walking faster. */
  hurry: boolean;
  /** It is on its way off the screen, to a place on another: at the edge it goes out of sight. */
  leaving: boolean;
}

/** Food dropped on the grass, three cells wide from x. */
export interface Crumb {
  readonly x: number;
  bites: number;
  readonly kind: number;
  /** Rows still to fall before it lands on the grass. */
  fall: number;
}

export interface Crowd {
  readonly ants: Ant[];
  readonly crumbs: Crumb[];
  /** Ants that went to bed (positive) or got up (negative) since the colony's sleepers were counted. */
  sleepersShift: number;
  /** The nest's picture must be made again: a bite was taken, food landed, an ant went to bed or got up. */
  pictureStale: boolean;
  nextId: number;
  /** The ants keep inside (rain, a beetle about): no job takes them up onto the grass, and foragers stay away. */
  inside: boolean;
  /** Drops of food that landed on the grass since the app last looked (for the patter, with "Sounds" on). */
  landed: number;
  /** Ants that went out of sight over the screen's edge in the last update, and the cell they left by. */
  readonly exited: { ant: Ant; cell: number }[];
}

export function newCrowd(): Crowd {
  return { ants: [], crumbs: [], sleepersShift: 0, pictureStale: false, nextId: 1, inside: false, landed: 0, exited: [] };
}

/** A drop of food is this many bites; this many drops may lie on the grass at once. */
export const BITES = 4;
const MAX_CRUMBS = 3;
/** Rows a drop of food falls through the sky, one a tick, before it lands. */
const FALL_ROWS = 2;

/** Ms per step: between these, the ant's own. */
const PACE_MS: readonly [number, number] = [200, 290];
/** How long things take, in ms. */
const WIGGLE_MS = 380;
const MEET_PAUSE_MS = 600;
const AWAY_MS: readonly [number, number] = [6000, 18000];
const DROP_MS = 600;
const PACK_MS = 1500;
const PUT_FOOD_MS = 700;
const BITE_MS = 900;
const PICK_EGG_MS = 1200;
const PUT_EGG_MS = 900;
const LOOK_ROUND_MS: readonly [number, number] = [700, 3200];
const LOST_MS: readonly [number, number] = [800, 2300];
const WAIT_INSIDE_MS: readonly [number, number] = [1500, 4000];
/** A hurrying ant takes this share of its usual time a step. */
const HURRY = 0.55;

/** How likely each job is when an ant chooses one (when it may have it at all). */
const WEIGHT: Record<Job, number> = { fetch: 12, rest: 8, dig: 5, fill: 5, wander: 3, forage: 2, nurse: 2, cocoon: 2, tidy: 2, shelter: 0 };
/** At most this share of the ants on the move dig at once; at most this many fetch dropped food. */
const DIGGER_SHARE = 0.3;
const MAX_FETCHERS = 4;
/** Now and then an ant goes to bed even when it need not. */
const EARLY_BED_CHANCE = 0.12;
/** Ms between the ants of a screen just shown starting off. */
const STAGGER_MS = 160;
/** The chance a wandering ant goes off the screen along a tunnel, and that a new ant comes in along one. */
const WANDER_OFF_CHANCE = 0.18;
const COME_IN_CHANCE = 0.35;
/** The chance each tick that one more ant gets up, while fewer than wanted are on the move. */
const GET_UP_CHANCE = 0.05;

/**
 * How many ants are on the move on the screen: more for a bigger colony and for more of its nest on the screen, and a
 * few more while there is food to fetch. A screen not dug yet has only the ants that come for food.
 */
export function wanted(colony: Colony, crowd: Crowd): number {
  const bites = crowd.crumbs.reduce((n, c) => n + c.bites, 0);
  const floors = groundOf(colony).floors.length;
  if (floors === 0) return Math.min(3, bites);
  // Floors are about half the nest's open cells: the share of the nest on this screen.
  const share = Math.min(1, floors / Math.max(1, colony.cells / 2));
  return Math.max(3, Math.min(11, Math.round(2 + (colony.workers * share) / 9))) + Math.min(3, bites);
}

/** Enough ants on the move for the colony, spread round the nest's floors (for when the live view starts). */
export function populate(colony: Colony, crowd: Crowd, now: number, rand: Random): void {
  const floors = groundOf(colony).floors;
  for (let k = crowd.ants.length; k < wanted(colony, crowd) && floors.length > 0; k += 1) {
    const ant = spawn(colony, crowd, now, rand);
    if (ant === null) break;
    const cell = pick(rand, floors);
    ant.trail = [cell, cell, cell];
    // One after another, so that their first routes are not all worked out in the same tick.
    ant.next = now + 250 + k * STAGGER_MS;
  }
  // They were already up: the bedrooms keep as many sleepers as before.
  crowd.sleepersShift = 0;
}

/**
 * A new ant gets up in a bedroom on the screen (or the queen's chamber), or comes in over the screen's edge when
 * there is no bed on it. Null while there is neither.
 */
export function spawn(colony: Colony, crowd: Crowd, now: number, rand: Random): Ant | null {
  const g = groundOf(colony);
  const along = tunnelEdges(g);
  // Some come in along the tunnels from other parts of the nest, even where there are beds.
  const inBed = along.length > 0 && chance(rand, COME_IN_CHANCE) ? [] : beds(colony);
  const cells = inBed.length > 0 ? inBed : along.length > 0 ? along : g.exits;
  if (cells.length === 0) return null;
  const cell = pick(rand, cells);
  const ant: Ant = {
    id: crowd.nextId,
    age: 1 + Math.floor(rand() * Math.min(60, dayOf(colony) + 1)),
    trail: [cell, cell, cell],
    path: [],
    carry: null,
    job: "wander",
    stage: 0,
    rethink: true,
    next: now + uniform(rand, 300, 900),
    pace: Math.floor(uniform(rand, PACE_MS[0], PACE_MS[1])),
    away: -1,
    wiggle: 0,
    doing: inBed.length > 0 ? "Getting up" : "Coming along the nest",
    gone: false,
    hurry: false,
    leaving: false,
  };
  crowd.nextId += 1;
  crowd.ants.push(ant);
  if (inBed.length > 0 && floorsOf(colony, "bedroom").length > 0) {
    crowd.sleepersShift -= 1;
    crowd.pictureStale = true;
  }
  return ant;
}

const head = (ant: Ant): number => ant.trail[0] ?? -1;

function goTo(g: Ground, ant: Ant, targets: number[]): boolean {
  if (ant.trail.length === 0) return false;
  const path = route(g, head(ant), targets);
  if (path === null) return false;
  ant.path = path;
  ant.leaving = false;
  return true;
}

/** To one of some places on the screen, or, when there is none it can reach, off the screen to look elsewhere. */
function goOrLeave(g: Ground, ant: Ant, targets: number[]): boolean {
  if (goTo(g, ant, targets)) return true;
  const exits = g.exits.filter((c) => c !== head(ant));
  if (!goTo(g, ant, exits)) return false;
  ant.leaving = true;
  return true;
}

/** Pauses an ant, then it chooses a new job. */
function done(ant: Ant, now: number, ms: number): void {
  ant.next = now + ms;
  ant.rethink = true;
}

// ---------------------------------------------------------------- jobs

/** Gives an ant that has finished its job a new one, chosen by what the colony needs now. */
function newJob(g: Ground, crowd: Crowd, ant: Ant, now: number, rand: Random): void {
  const colony = g.colony;
  ant.stage = 0;
  ant.carry = null;
  ant.rethink = false;
  ant.hurry = false;
  const count = (job: Job): number => crowd.ants.filter((a) => a !== ant && a.job === job && !a.gone).length;
  const moving = crowd.ants.filter((a) => !a.gone).length;
  const bites = crowd.crumbs.reduce((n, c) => n + (c.fall > 0 ? 0 : c.bites), 0);
  // Kept inside, an ant only looks round the tunnels, tends eggs or goes to bed: every other job leads up onto the grass.
  const open: Job[] = crowd.inside ? ["wander"] : ["forage", "wander"];
  if (!crowd.inside && bites > 0 && count("fetch") < Math.min(MAX_FETCHERS, bites)) open.push("fetch");
  const project = colony.project;
  if (!crowd.inside && project !== null && digSpot(colony, project).length > 0) {
    const job: Job = project.kind === "fill" ? "fill" : "dig";
    // Filling needs soil from a heap on the screen.
    const soil = job === "dig" || heapSpots(g, xOf(head(ant))).length > 0;
    if (soil && count(job) < Math.max(1, Math.round(moving * DIGGER_SHARE))) open.push(job);
  }
  if (moving > wanted(colony, crowd) || (moving > 3 && chance(rand, EARLY_BED_CHANCE))) open.push("rest");
  if (floorsOf(colony, "nursery").length > 0 && queenSide(colony).length > 0 && colony.eggs >= 1) open.push("nurse");
  // The young spinning cocoons are moved from a nursery to a cocoon room; scraps of old food go to the rubbish room.
  if (floorsOf(colony, "nursery").length > 0 && floorsOf(colony, "cocoon").length > 0 && colony.pupae >= 1) open.push("cocoon");
  if (floorsOf(colony, "midden").length > 0 && pantry(colony).length > 0) open.push("tidy");
  let roll = rand() * open.reduce((n, job) => n + WEIGHT[job], 0);
  ant.job = open.find((job) => (roll -= WEIGHT[job]) <= 0) ?? "wander";
  begin(g, crowd, ant, now, rand);
}

/** Sets an ant off on the first leg of its job. One that cannot get there rests a moment and chooses again. */
function begin(g: Ground, crowd: Crowd, ant: Ant, now: number, rand: Random): void {
  const colony = g.colony;
  let ok = false;
  switch (ant.job) {
    case "dig":
      ok = goTo(g, ant, digSpot(colony, colony.project));
      ant.doing = "Off to dig at the end of a tunnel";
      break;
    case "fill":
      ok = goTo(g, ant, heapSpots(g, xOf(head(ant))));
      ant.doing = "Off to fetch soil to fill an old tunnel";
      break;
    case "forage":
      {
        // Over the grass at the screen's side mostly, now and then along a tunnel out of sight.
        const out = grassEdges(g);
        ok = goTo(g, ant, out.length > 0 && chance(rand, 0.75) ? out : out.concat(tunnelEdges(g)));
      }
      ant.doing = "Heading out to look for food";
      break;
    case "fetch": {
      const crumb = crowd.crumbs.find((c) => c.bites > 0 && c.fall === 0);
      if (crumb !== undefined) ok = goTo(g, ant, crumbSides(g, crumb.x));
      ant.doing = "Going for the food you dropped";
      break;
    }
    case "nurse":
      ok = goTo(g, ant, queenSide(colony));
      ant.doing = "Fetching an egg from the queen";
      break;
    case "cocoon":
      ok = goTo(g, ant, floorsOf(colony, "nursery"));
      ant.doing = "Fetching a cocoon from the nursery";
      break;
    case "tidy":
      ok = goTo(g, ant, pantry(colony));
      ant.doing = "Clearing old scraps out of the pantry";
      break;
    case "rest":
      ok = goOrLeave(g, ant, beds(colony));
      ant.doing = "Going to bed";
      break;
    case "wander": {
      // Now and then off along a tunnel to another part of the nest, out of sight.
      const away = tunnelEdges(g);
      if (away.length > 0 && chance(rand, WANDER_OFF_CHANCE) && goTo(g, ant, away)) {
        ant.leaving = true;
        ant.doing = "Off along a tunnel to another part of the nest";
        ok = true;
        break;
      }
      ok = g.floors.length > 0 && goTo(g, ant, [pick(rand, g.floors)]);
      ant.doing = "Looking round the tunnels";
      break;
    }
    case "shelter":
      ok = goTo(g, ant, deepFloors(g));
      ant.doing = "Hurrying inside";
      break;
  }
  if (!ok) {
    ant.job = "wander";
    ant.path = [];
    ant.doing = "Resting a moment";
    done(ant, now, uniform(rand, LOST_MS[0], LOST_MS[1]));
  }
}

/** The ant got where its leg led: what it does there, and where it goes next. */
function arrive(g: Ground, crowd: Crowd, ant: Ant, now: number, rand: Random): void {
  const colony = g.colony;
  const cell = head(ant);
  const onward = (targets: number[], doing: string): void => {
    if (goOrLeave(g, ant, targets)) ant.doing = doing;
    else newJob(g, crowd, ant, now, rand);
  };
  if (ant.leaving) {
    // At the screen's edge: out of sight, on its way to a place on another screen.
    ant.gone = true;
    crowd.exited.push({ ant, cell });
    return;
  }
  switch (ant.job) {
    case "dig":
      if (ant.stage === 0) {
        ant.stage = 1;
        ant.wiggle = 4 + Math.floor(rand() * 5);
        ant.doing = "Digging";
      } else if (ant.stage === 1) {
        ant.stage = 2;
        ant.carry = "soil";
        onward(heapSpots(g, xOf(cell)), "Carrying soil up to the heap");
      } else {
        ant.carry = null;
        ant.doing = "Dropping soil on the heap";
        done(ant, now, DROP_MS);
      }
      return;
    case "fill":
      if (ant.stage === 0) {
        ant.stage = 1;
        ant.carry = "soil";
        onward(digSpot(colony, colony.project), "Bringing soil down to fill an old tunnel");
      } else {
        ant.carry = null;
        ant.doing = "Packing soil into an old tunnel";
        done(ant, now, PACK_MS);
      }
      return;
    case "forage":
      if (ant.stage === 0) {
        // Over the edge and out of sight; back later with food (see update).
        ant.stage = 1;
        ant.away = cell;
        ant.doing = "Out of sight, looking for food";
        ant.trail = [];
        ant.path = [];
        ant.next = now + uniform(rand, AWAY_MS[0], AWAY_MS[1]);
      } else {
        ant.doing = ant.carry === 0 && floorsOf(colony, "granary").length > 0 ? "Putting a seed in the granary" : "Putting food in the pantry";
        ant.carry = null;
        done(ant, now, PUT_FOOD_MS);
      }
      return;
    case "fetch":
      if (ant.stage === 0) {
        const crumb = crowd.crumbs.find((c) => c.bites > 0 && Math.abs(c.x + 1 - xOf(cell)) <= 3);
        if (crumb === undefined) return newJob(g, crowd, ant, now, rand);
        crumb.bites -= 1;
        crowd.pictureStale = true;
        ant.carry = crumb.kind;
        ant.stage = 1;
        ant.next = now + BITE_MS;
        onward(pantry(colony, crumb.kind), crumb.kind === 0 && floorsOf(colony, "granary").length > 0 ? "Carrying a seed of your food to the granary" : "Carrying a bite of your food to the pantry");
      } else {
        ant.carry = null;
        carriedIn(colony);
        crowd.pictureStale = true;
        ant.doing = "Putting your food in the pantry";
        done(ant, now, PUT_FOOD_MS);
      }
      return;
    case "nurse":
      if (ant.stage === 0) {
        ant.stage = 1;
        ant.carry = "egg";
        ant.next = now + PICK_EGG_MS;
        onward(floorsOf(colony, "nursery"), "Taking an egg to the nursery");
      } else {
        ant.carry = null;
        ant.doing = "Laying the egg down in the nursery";
        done(ant, now, PUT_EGG_MS);
      }
      return;
    case "cocoon":
      if (ant.stage === 0) {
        ant.stage = 1;
        ant.carry = "cocoon";
        ant.next = now + PICK_EGG_MS;
        onward(floorsOf(colony, "cocoon"), "Carrying a cocoon to the cocoon room");
      } else {
        ant.carry = null;
        ant.doing = "Laying the cocoon down with the others";
        done(ant, now, PUT_EGG_MS);
      }
      return;
    case "tidy":
      if (ant.stage === 0) {
        ant.stage = 1;
        ant.carry = "scrap";
        ant.next = now + PICK_EGG_MS;
        onward(floorsOf(colony, "midden"), "Taking scraps to the rubbish room");
      } else {
        ant.carry = null;
        ant.doing = "Dropping scraps on the rubbish heap";
        done(ant, now, PUT_EGG_MS);
      }
      return;
    case "rest":
      ant.gone = true;
      if (floorsOf(colony, "bedroom").length > 0) {
        crowd.sleepersShift += 1;
        crowd.pictureStale = true;
      }
      return;
    case "wander":
      ant.doing = "Resting a moment";
      done(ant, now, uniform(rand, LOOK_ROUND_MS[0], LOOK_ROUND_MS[1]));
      return;
    case "shelter":
      ant.hurry = false;
      ant.doing = "Waiting inside till it passes";
      done(ant, now, uniform(rand, WAIT_INSIDE_MS[0], WAIT_INSIDE_MS[1]));
      return;
  }
}

// ---------------------------------------------------------------- keeping inside

/** Floors a little way below the grass, where an ant is safe: made again only when the nest changes. */
let deep: { g: Ground; cells: number[] } | null = null;

function deepFloors(g: Ground): number[] {
  if (deep !== null && deep.g === g) return deep.cells;
  const below = g.floors.filter((c) => yOf(c) >= TOPSOIL + 2);
  deep = { g, cells: below.length > 0 ? below : g.floors.slice() };
  return deep.cells;
}

/** Sends an ant inside in a hurry, carrying whatever it has. */
function shelter(g: Ground, ant: Ant, now: number, doing: string): void {
  ant.job = "shelter";
  ant.stage = 0;
  ant.rethink = false;
  ant.wiggle = 0;
  ant.hurry = true;
  if (!goTo(g, ant, deepFloors(g))) ant.path = [];
  ant.doing = doing;
  ant.next = Math.min(ant.next, now + ant.pace * HURRY);
}

/**
 * Something on the grass makes it unsafe. Ants on the grass at columns where `near` holds hurry home (those already
 * carrying food home just hurry), and ants inside heading up onto the grass turn back. Says whether any ant was sent.
 */
export function takeCover(colony: Colony, crowd: Crowd, now: number, near: (x: number) => boolean, doing: string): boolean {
  const g = groundOf(colony);
  let sent = false;
  for (const ant of crowd.ants) {
    if (ant.gone || ant.trail.length === 0 || ant.job === "shelter") continue;
    const end = ant.path.length > 0 ? ant.path[ant.path.length - 1] : head(ant);
    if (onGrass(head(ant))) {
      if (!near(xOf(head(ant)))) continue;
      if (ant.carry !== null && ant.carry !== "soil" && !onGrass(end)) {
        if (!ant.hurry) sent = true;
        ant.hurry = true;
        continue;
      }
    } else if (ant.path.length === 0 || !onGrass(end)) continue;
    shelter(g, ant, now, doing);
    sent = true;
  }
  return sent;
}

// ---------------------------------------------------------------- the crowd, tick by tick

/** Food in the air falls a row, and those that reach the grass are counted. True when any fell. */
function landCrumbs(crowd: Crowd): boolean {
  let fell = false;
  for (const crumb of crowd.crumbs) {
    if (crumb.fall > 0) {
      crumb.fall -= 1;
      fell = true;
      if (crumb.fall === 0) crowd.landed += 1;
    }
  }
  return fell;
}

/**
 * Moves every ant that is due, and lands food that is falling. True when the ant layer changed. `nestChanged`
 * says cells were dug or filled in since the last call, so routes may need working out again.
 */
export function update(colony: Colony, crowd: Crowd, now: number, rand: Random, nestChanged: boolean): boolean {
  crowd.exited.length = 0;
  if (landCrumbs(crowd)) crowd.pictureStale = true;
  const g = groundOf(colony);
  let changed = false;
  for (const ant of crowd.ants) {
    if (ant.gone || now < ant.next) continue;
    if (ant.trail.length === 0 && crowd.inside) {
      // Out of sight, it waits while the ants keep inside (nothing on the display changes).
      ant.next = now + 1000;
      continue;
    }
    changed = true;
    if (ant.trail.length === 0) {
      // Back from out of sight with food, by the way it left (or any edge of the screen).
      const back = ant.away >= 0 && standable(colony, ant.away) && local(ant.away) >= 0 ? ant.away : (g.exits[0] ?? -1);
      if (back < 0) {
        ant.gone = true;
        continue;
      }
      ant.trail = [back, back, back];
      ant.away = -1;
      ant.carry = Math.floor(rand() * FOODS.length);
      ant.stage = 2;
      if (!goOrLeave(g, ant, pantry(colony, ant.carry))) ant.path = [];
      ant.doing = ant.carry === 0 && floorsOf(colony, "granary").length > 0 ? "Bringing a seed home to the granary" : "Bringing food home";
      ant.next = now + ant.pace;
      continue;
    }
    if (ant.rethink) {
      newJob(g, crowd, ant, now, rand);
      if (ant.path.length === 0) continue;
    }
    if (nestChanged && ant.path.some((c) => !standable(colony, c))) {
      // Its way was filled in: find another, or stop and choose again.
      if (!goTo(g, ant, [ant.path[ant.path.length - 1]])) ant.path = [];
    }
    if (!standable(colony, head(ant))) {
      // The soil was put back where it stood.
      ant.gone = true;
      continue;
    }
    if (ant.wiggle > 0) {
      // Digging: a step back and forth at the face.
      ant.wiggle -= 1;
      const [a, b] = ant.trail;
      if (a !== b) ant.trail = [b, a, ant.trail[2]];
      ant.next = now + WIGGLE_MS;
      continue;
    }
    const step = ant.path.shift();
    if (step === undefined) {
      arrive(g, crowd, ant, now, rand);
      if (ant.next <= now) ant.next = now + ant.pace;
      continue;
    }
    ant.trail = [step, ant.trail[0], ant.trail[1]];
    if (ant.hurry) {
      ant.next = now + ant.pace * HURRY;
      continue;
    }
    // Ants that meet stop a moment, nose to nose.
    const met = crowd.ants.some((o) => o !== ant && !o.gone && o.trail.length > 0 && Math.abs(xOf(o.trail[0]) - xOf(step)) + Math.abs(yOf(o.trail[0]) - yOf(step)) === 1);
    ant.next = now + ant.pace + (met && chance(rand, 0.4) ? MEET_PAUSE_MS : 0);
  }
  for (let k = crowd.ants.length - 1; k >= 0; k -= 1) if (crowd.ants[k].gone) crowd.ants.splice(k, 1);
  if (crowd.ants.length < wanted(colony, crowd) && chance(rand, GET_UP_CHANCE) && spawn(colony, crowd, now, rand) !== null) changed = true;
  for (let k = crowd.crumbs.length - 1; k >= 0; k -= 1) if (crowd.crumbs[k].bites <= 0) crowd.crumbs.splice(k, 1);
  return changed;
}

/** The ants that can be followed: those in sight, and the one followed even while it is out of sight. */
export function followable(crowd: Crowd, followed: number): { id: number; x: number }[] {
  return crowd.ants
    .filter((a) => !a.gone && (a.trail.length > 0 || a.id === followed))
    .map((a) => ({ id: a.id, x: xOf(a.trail.length > 0 ? a.trail[0] : Math.max(0, a.away)) }));
}

/** Whether food three cells wide from column x has room on the screen's grass, away from entrances, heaps and food. */
function roomFor(colony: Colony, crowd: Crowd, x: number): boolean {
  const g = groundOf(colony);
  if (!shows(x - 1, GRASS) || !shows(x + 3, GRASS)) return false;
  if (colony.nest.entrances.some((e) => Math.abs(e - x - 1) < 7)) return false;
  if (crowd.crumbs.some((c) => Math.abs(c.x - x) < 6)) return false;
  return !g.heaps.has(at(x, GRASS)) && !g.heaps.has(at(x + 1, GRASS)) && !g.heaps.has(at(x + 2, GRASS));
}

/** A column where food can lie on the grass, or -1 when there is no room (or enough food lies there already). */
export function foodSpot(colony: Colony, crowd: Crowd, rand: Random): number {
  if (crowd.crumbs.length >= MAX_CRUMBS) return -1;
  for (let tries = 0; tries < 30; tries += 1) {
    const x = left() + Math.floor(uniform(rand, 3, VIEW_W - 6));
    if (roomFor(colony, crowd, x)) return x;
  }
  return -1;
}

/** Drops food on the grass, away from the entrances and the other drops. Says why when it cannot. */
export function dropCrumb(colony: Colony, crowd: Crowd, rand: Random): Crumb | "plenty" | "no room" {
  if (crowd.crumbs.length >= MAX_CRUMBS) return "plenty";
  const x = foodSpot(colony, crowd, rand);
  if (x < 0) return "no room";
  const crumb: Crumb = { x, bites: BITES, kind: Math.floor(rand() * FOODS.length), fall: FALL_ROWS };
  crowd.crumbs.push(crumb);
  return crumb;
}

/** The bit of leaf in FOODS. */
export const LEAF_FOOD = 1;

/**
 * A leaf that blew in lands at column x as food (no fall, so no patter: nobody dropped it). False when the
 * spot was taken meanwhile: the leaf is gone then.
 */
export function landLeaf(colony: Colony, crowd: Crowd, x: number): boolean {
  if (!roomFor(colony, crowd, x)) return false;
  crowd.crumbs.push({ x, bites: BITES, kind: LEAF_FOOD, fall: 0 });
  crowd.pictureStale = true;
  return true;
}

// ---------------------------------------------------------------- the ant layer

/** The ant layer's cells, one screen's worth, used again for every frame: a colour number a cell, 0 for clear. */
const layer = new Uint8Array(VIEW_W * VIEW_H);
let layerPalette: { look: Look; pal: Palette } | null = null;

/** A visitor's pixels (visitors.ts), drawn over the ants: cells of the screen (row by row, 72 a row). */
export interface Overlay {
  readonly cells: readonly number[];
  readonly colors: readonly string[];
}

/** The ant layer: every ant in sight over a clear background, `followed` in gold, and a visitor over them. */
export function antLayer(crowd: Crowd, look: Look, followed: number, visitor: Overlay | null = null): string {
  if (layerPalette === null || layerPalette.look !== look) {
    // Every color an ant, what it carries or a visitor can have, in a fixed order, so the letters never change.
    const pal = new Palette();
    for (const color of [...look.ant, ...look.gold, look.heap, EGG, ...FOODS, ...VISITOR_COLORS]) pal.key(color);
    layerPalette = { look, pal };
  }
  const pal = layerPalette.pal;
  const grid = layer;
  grid.fill(0);
  for (const ant of crowd.ants) {
    if (ant.gone || ant.trail.length === 0) continue;
    const colors = ant.id === followed ? [look.gold[0], look.gold[1], look.gold[1]] : look.ant;
    // Rear first, so the head is on top where the trail folds over itself.
    for (let k = 2; k >= 0; k -= 1) {
      const c = ant.trail[k] === undefined ? -1 : local(ant.trail[k]);
      if (c >= 0) grid[c] = pal.key(colors[k]);
    }
    if (ant.carry !== null) {
      const c = local(carrySpot(ant));
      const color = ant.carry === "soil" ? look.heap : ant.carry === "egg" ? EGG : ant.carry === "cocoon" ? PUPA : ant.carry === "scrap" ? SCRAP : FOODS[ant.carry % FOODS.length];
      if (c >= 0) grid[c] = pal.key(color);
    }
  }
  if (visitor !== null) visitor.cells.forEach((c, k) => {
    if (c >= 0 && c < grid.length) grid[c] = pal.key(visitor.colors[k]);
  });
  return xpm(grid, pal, VIEW_W, VIEW_H);
}

/** Where a carried thing shows: held up over the head, or in front of it on the way up or down. */
function carrySpot(ant: Ant): number {
  const [h, m] = ant.trail;
  if (h === undefined) return -1;
  if (m !== undefined && m !== h && xOf(m) === xOf(h)) return h + (h - m);
  return h - W;
}
