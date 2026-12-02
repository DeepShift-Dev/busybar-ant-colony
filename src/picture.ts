// The still part of the front display, as one XPM picture the BUSY Bar draws in a single element: the screen of the
// ground in view (view.ts), with the soil's grain and stones, the tunnels and chambers, the queen and her eggs, the
// young in the nurseries, the food in the pantries, ants asleep in the bedrooms, and the heaps of soil beside the
// entrances. On the top level the sky is left clear: the sky animation shows through. The deep level's soil is
// darker. The ants on the move are drawn over this by ants.ts.
//
// No device imports: tools/grow.ts draws the weeks of growth with it under Node.
import type { Crumb } from "./ants.ts";
import { type Colony, type DayRecord, day as dayOf } from "./colony.ts";
import { GRASS, type Room, TOPSOIL, VIEW_H, VIEW_W, W, at, roomFloor, xOf, yOf as yOfCell } from "./nest.ts";
import { left, local, top, view } from "./view.ts";
import { lighter, moundBase, moundColors } from "./mound.ts";
import { hash } from "./random.ts";

export { hash };

/** A look: the colors of the ground and the ants, as #RRGGBB. */
export interface Look {
  readonly soil: readonly string[];
  /** The deep level's soil: darker. */
  readonly deep: readonly string[];
  readonly topsoil: readonly string[];
  readonly stone: readonly string[];
  readonly packed: readonly string[];
  readonly tunnel: string;
  readonly floor: string;
  readonly heap: string;
  /** Workers: head, middle, rear. Asleep: head, rear. The queen: head, rear. Followed: head, rear. */
  readonly ant: readonly string[];
  readonly asleep: readonly string[];
  readonly queen: readonly string[];
  readonly gold: readonly string[];
}

export const LOOKS: Record<"sand" | "earth", Look> = {
  // Light sand tunnels in brown soil, dark ants: a glass colony on a desk.
  sand: {
    soil: ["#482D19", "#583820", "#6C482A", "#7E5A38"],
    deep: ["#30200F", "#3B2714", "#4A321C", "#583E25"],
    topsoil: ["#3A2616", "#2E1E12"],
    stone: ["#77726D", "#97928C"],
    packed: ["#8C6840", "#6E4E2E"],
    tunnel: "#D4B07A",
    floor: "#C29E6A",
    heap: "#A07446",
    ant: ["#3A2418", "#22140E", "#120A08"],
    // Asleep, the rear is the dark topsoil's colour (it was 4 steps darker): one colour fewer, for the hills' lit side.
    asleep: ["#4A3022", "#2E1E12"],
    queen: ["#5A2E1C", "#3A1A10"],
    gold: ["#FFD24A", "#D99A1E"],
  },
  // Dark tunnels, red ants: calmer at night.
  earth: {
    soil: ["#2E1C0F", "#3A2414", "#48301C", "#5A3E26"],
    deep: ["#21150B", "#2A1A0E", "#352215", "#432D1C"],
    // The dark topsoil is the tunnel floor's colour (it was 2 steps darker): one colour fewer, for the hills' lit side.
    topsoil: ["#24170D", "#1E120B"],
    stone: ["#57534F", "#6F6A65"],
    packed: ["#5E4428", "#4A341E"],
    tunnel: "#140B07",
    floor: "#1E120B",
    heap: "#6E4E2E",
    ant: ["#F05A32", "#C83C22", "#962616"],
    asleep: ["#9A3A22", "#6E2616"],
    queen: ["#FF8A3C", "#C8501E"],
    gold: ["#FFD24A", "#D99A1E"],
  },
};

export const EGG = "#FFFCF0";
export const LARVA = "#F5E4B9";
export const PUPA = "#D7AF73";
/** Husks and scraps in the rubbish room, and carried there. */
export const SCRAP = "#7A6A52";
/** Kinds of food: a seed, a bit of leaf, a berry, a crumb. Each has its color and a lighter one for its top. */
export const FOODS: readonly string[] = ["#E6B93C", "#4CA83A", "#B8203E", "#E8D8B0"];
export const FOOD_TOPS: readonly string[] = ["#FFE08A", "#8AD860", "#F06080", "#FFF6E0"];
/**
 * A lump of food as it lies: [column from its left, rows up] of each bite, three on the ground and one on top, the
 * last one shown lit. Bites are taken from the top down. The hill draws the same lump (hill.ts).
 */
export const LUMP: readonly (readonly [number, number])[] = [[0, 0], [2, 0], [1, 0], [1, 1]];

/** The letter each color has in an XPM picture, by its number in the palette; number 0, ".", is clear. */
const LETTERS = ".abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

/**
 * The colors of a picture, each with a number from 1. A picture is a Uint8Array of these numbers, a byte a cell:
 * an array of one-letter strings takes several times the memory on the BUSY Bar.
 */
export class Palette {
  readonly colors: string[] = [];
  private readonly numbers = new Map<string, number>();
  private header: string[] = [];
  /** The color's number, given to it the first time it is asked for. */
  key(color: string): number {
    const known = this.numbers.get(color);
    if (known !== undefined) return known;
    this.colors.push(color);
    this.numbers.set(color, this.colors.length);
    return this.colors.length;
  }
  /** The XPM header for pictures in these colors: made again only when a color was added. */
  headerFor(width: number, height: number): string[] {
    if (this.header.length !== this.colors.length + 3) {
      this.header = ["! XPM2", `${width} ${height} ${this.colors.length + 1} 1`, ". c none"];
      this.colors.forEach((color, k) => this.header.push(`${LETTERS[k + 1]} c ${color}`));
    }
    return this.header;
  }
}


export interface Extras {
  /** The time-lapse shows the nest as it was at the end of this day of the colony's life. */
  readonly day?: number;
  /** The queen is the one followed: she is drawn in gold. */
  readonly queenGold?: boolean;
  /** Food on the grass: where it lies and how many bites are left. */
  readonly crumbs?: readonly Crumb[];
  /** Ants that went to sleep while watched, or got up: added to (or taken from) the bedrooms' sleepers. */
  readonly sleepersShift?: number;
}

/** Where things lie in a room's floor: cells for one kind each, filled from the middle outward. */
function slots(room: Room): number[] {
  const floor = roomFloor(room);
  const mid = (floor.length - 1) / 2;
  return floor.map((_c, k) => k).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid) || a - b).map((k) => floor[k]);
}

/** The share of the workers asleep in the bedrooms, and the columns each takes (three cells and a gap). */
export const ASLEEP_SHARE = 0.3;
const SLEEPER_SPACING = 4;
/** The columns a cocoon takes in a cocoon room: two cells and a gap. */
const COCOON_SPACING = 3;

/** The queen: six cells wide, two high, facing right. "h" head, "r" rear. */
const QUEEN_TOP = ".rr..h";
const QUEEN_BOTTOM = "rrrrhh";

/** Where the queen lies in her chamber: the cell of her rear end on the floor, and which way she faces. */
export function queenSpot(colony: Colony): { x: number; y: number; dir: number } | null {
  const room = colony.nest.rooms.find((r) => r.role === "queen");
  if (room === undefined) return null;
  const width = room.x1 - room.x0 + 1;
  const dir = hash(colony.seed, 7) < 0.5 ? 1 : -1;
  const x = room.x0 + Math.floor((width - 6) / 2);
  return { x, y: room.floor, dir };
}

// ---------------------------------------------------------------- every screen its own soil

/**
 * What makes a screen's soil its own (a play-test asked for every soil screen to be unique): each of the four screens of a
 * level has a different one, shuffled by the colony's seed, so no two screens of a colony look alike and no two
 * colonies lay them out the same. Each also has its own grain, lighter or darker.
 */
export type Theme = "roots" | "rootlets" | "pebbles" | "loam" | "clay" | "chalk" | "fossil" | "water";
const TOP_THEMES: readonly Theme[] = ["roots", "rootlets", "pebbles", "loam"];
const DEEP_THEMES: readonly Theme[] = ["clay", "chalk", "fossil", "water"];

/** The share of the soil in each of the four grain colours, as running totals: a screen's soil lighter or darker. */
const GRAIN: Record<Theme, readonly [number, number, number]> = {
  roots: [0.1, 0.7, 0.92],
  rootlets: [0.14, 0.8, 0.95],
  pebbles: [0.2, 0.85, 0.97],
  loam: [0.38, 0.92, 0.985],
  clay: [0.14, 0.8, 0.95],
  chalk: [0.08, 0.66, 0.9],
  fossil: [0.2, 0.85, 0.97],
  water: [0.42, 0.93, 0.99],
};

/** Colours a theme adds to its screen's palette (the top level's themes use the soil's own). */
const THEME_COLORS: Record<"sand" | "earth", Partial<Record<Theme, readonly string[]>>> = {
  sand: { clay: ["#7A3C1E", "#94502C"], chalk: ["#BDB4A2"], fossil: ["#CFC2A6"], water: ["#3E6E9E", "#78A8D0"] },
  earth: { clay: ["#5A2A14", "#70361C"], chalk: ["#8E887C"], fossil: ["#A89C84"], water: ["#2C5478", "#5C88B0"] },
};

/** The theme of a screen of a colony's ground. */
export function themeOf(seed: number, screen: number, level: number): Theme {
  const list = level > 0 ? DEEP_THEMES : TOP_THEMES;
  const rank = (t: Theme): number => hash(seed, 60 + level * 8 + list.indexOf(t));
  const order = list.slice().sort((a, b) => rank(a) - rank(b));
  return order[screen % order.length];
}

/** A spiral shell, for the fossil screen: "#" its colour, "s" the stone's light grey. */
const SHELL = [".###.", "#sss#", "#s#s#", "#ss##", ".##.."];

/**
 * Draws a screen's own features into its bare ground: only over soil (never a stone, the topsoil or the sky), so the
 * tunnels dug later cut through them. `put` sets a cell of the screen, `r` gives the screen's own random numbers.
 */
function decorate(theme: Theme, look: Look, extra: readonly string[], r: (k: number) => number, put: (lx: number, ly: number, color: string) => void): void {
  const W2 = VIEW_W;
  if (theme === "roots") {
    // One or two tree roots down from the grass, thick at first, with thin roots off them.
    const roots = r(1) < 0.5 ? 1 : 2;
    for (let n = 0; n < roots; n += 1) {
      let x = 6 + Math.floor(r(10 + n) * (W2 - 12));
      const length = 7 + Math.floor(r(20 + n) * 6);
      for (let k = 0; k < length; k += 1) {
        const y = TOPSOIL + 1 + k;
        put(x, y, look.heap);
        if (k < 4) put(x + 1, y, look.heap);
        if (k === 3 || k === 6 || k === 9) {
          const dir = r(30 + n * 10 + k) < 0.5 ? -1 : 1;
          for (let b = 1; b <= 3 + Math.floor(r(40 + k) * 3); b += 1) put(x + dir * (b + 1), y + Math.floor(b / 2), look.packed[0]);
        }
        const turn = r(50 + n * 20 + k);
        if (turn < 0.25) x -= 1;
        else if (turn > 0.75) x += 1;
      }
    }
  } else if (theme === "rootlets") {
    // Fine grass roots hanging under the topsoil all along.
    for (let x = 0; x < W2; x += 1) {
      if (r(100 + x) > 0.45) continue;
      const length = 1 + Math.floor(r(200 + x) * 4);
      for (let k = 0; k < length; k += 1) put(x, TOPSOIL + 1 + k, look.packed[r(300 + x) < 0.5 ? 0 : 1]);
    }
  } else if (theme === "pebbles") {
    // A bed of gravel across the screen, thickest in its middle row.
    const mid = 8 + Math.floor(r(1) * 4);
    for (let y = mid - 3; y <= mid + 3; y += 1) {
      for (let x = 0; x < W2; x += 1) {
        const k = y * W2 + x;
        if (r(400 + k) < 0.3 - 0.07 * Math.abs(y - mid)) put(x, y, look.stone[r(500 + k) < 0.5 ? 0 : 1]);
      }
    }
  } else if (theme === "loam") {
    // Dark rich patches of old leaves rotted into the soil.
    for (let n = 0; n < 11; n += 1) {
      const x0 = Math.floor(r(600 + n) * (W2 - 3));
      const y0 = TOPSOIL + 2 + Math.floor(r(700 + n) * 10);
      for (let dy = 0; dy < 2; dy += 1) for (let dx = 0; dx < 3; dx += 1) if (r(800 + n * 6 + dy * 3 + dx) < 0.8) put(x0 + dx, y0 + dy, look.topsoil[(dx + dy) % 2]);
    }
  } else if (theme === "clay") {
    // A band of red clay winding across the screen.
    const base = 4 + Math.floor(r(1) * 6);
    const thick = 3 + (r(2) < 0.5 ? 0 : 1);
    const phase = r(3) * 6.28;
    for (let x = 0; x < W2; x += 1) {
      const top = base + Math.round(Math.sin(x / 9 + phase) * 1.5);
      for (let k = 0; k < thick; k += 1) {
        const edge = k === 0 || k === thick - 1;
        if (edge && r(900 + x * 4 + k) < 0.3) continue;
        put(x, top + k, extra[r(1000 + x * 4 + k) < 0.6 ? 0 : 1]);
      }
    }
  } else if (theme === "chalk") {
    // A thin seam of chalk with lumps along it, and a few specks.
    const base = 3 + Math.floor(r(1) * 9);
    const phase = r(2) * 6.28;
    for (let x = 0; x < W2; x += 1) {
      const y = base + Math.round(Math.sin(x / 11 + phase));
      put(x, y, extra[0]);
      if (x % 9 === 4 && r(1100 + x) < 0.7) {
        put(x + 1, y, extra[0]);
        put(x, y + 1, extra[0]);
        put(x + 1, y + 1, extra[0]);
      }
    }
    for (let n = 0; n < 12; n += 1) put(Math.floor(r(1200 + n) * W2), Math.floor(r(1300 + n) * VIEW_H), extra[0]);
  } else if (theme === "fossil") {
    // An old spiral shell turned to stone, and a few broken bits of others.
    const x0 = 8 + Math.floor(r(1) * (W2 - 20));
    const y0 = 3 + Math.floor(r(2) * 8);
    SHELL.forEach((row, dy) => {
      for (let dx = 0; dx < row.length; dx += 1) if (row[dx] !== ".") put(x0 + dx, y0 + dy, row[dx] === "#" ? extra[0] : look.stone[1]);
    });
    for (let n = 0; n < 4; n += 1) {
      const x = Math.floor(r(1400 + n) * (W2 - 2));
      const y = 1 + Math.floor(r(1500 + n) * (VIEW_H - 2));
      put(x, y, extra[0]);
      put(x + 1, y, extra[0]);
    }
  } else {
    // A damp seam where water seeps through, darker soil with drops along it.
    const base = 5 + Math.floor(r(1) * 7);
    const phase = r(2) * 6.28;
    for (let x = 0; x < W2; x += 1) {
      const y = base + Math.round(Math.sin(x / 10 + phase) * 1.2);
      put(x, y, look.deep[0]);
      put(x, y + 1, look.deep[0]);
      if (r(1600 + x) < 0.16) {
        put(x, y, extra[0]);
        put(x, y - 1, extra[1]);
      }
    }
  }
}

interface GroundCache {
  readonly seed: number;
  readonly look: Look;
  readonly screen: number;
  readonly level: number;
  readonly pal: Palette;
  /** The color of each cell of bare ground on the screen: clear above the topsoil, soil with grain and stones below. */
  readonly ground: Uint8Array;
}

let cached: GroundCache | null = null;
/**
 * The palette for each look, level and theme. The BUSY Bar draws an XPM of at most 32 colors: the top level has the
 * soil and topsoil, the deep level its darker soil and no grass or heaps, and a theme of the deep level its own one or
 * two (a clay band, chalk, a fossil, water).
 */
const palettes = new Map<string, Palette>();

function paletteOf(look: Look, deepDown: boolean, theme: Theme): Palette {
  const name = `${look === LOOKS.earth ? "earth" : "sand"}:${deepDown}:${theme}`;
  const known = palettes.get(name);
  if (known !== undefined) return known;
  // Only the screen in view's palette is kept: with a palette for each screen's own soil, keeping them all would hold
  // eight on the BUSY Bar once every screen has been seen.
  palettes.clear();
  const pal = new Palette();
  const ground = deepDown ? look.deep : [...look.soil, ...look.topsoil, look.heap, lighter(look.heap), SCRAP];
  const colors = [...ground, ...look.stone, ...look.packed, look.tunnel, look.floor, ...look.asleep, ...look.queen, ...look.gold, EGG, LARVA, PUPA, ...FOODS, ...FOOD_TOPS, ...themeColors(look, theme)];
  for (const color of colors) pal.key(color);
  palettes.set(name, pal);
  return pal;
}

/** The colours a theme adds, in the look's own shades. */
function themeColors(look: Look, theme: Theme): readonly string[] {
  return THEME_COLORS[look === LOOKS.earth ? "earth" : "sand"][theme] ?? [];
}

/**
 * The bare ground of the screen in view and the palette, worked out once for a colony, a look and a screen: the grain
 * of the soil takes a while to work out on the BUSY Bar, and it never changes. The palette has every color the nest's
 * picture may use, in a fixed order, so the letters stay the same from picture to picture.
 */
function groundOf(colony: Colony, look: Look): GroundCache {
  const v = view();
  if (cached !== null && cached.seed === colony.seed && cached.look === look && cached.screen === v.screen && cached.level === v.level) return cached;
  const theme = themeOf(colony.seed, v.screen, v.level);
  const pal = paletteOf(look, v.level > 0, theme);
  const ground = new Uint8Array(VIEW_W * VIEW_H);
  const x0 = left();
  const y0 = top();
  const [g1, g2, g3] = GRAIN[theme];
  // The colours' numbers looked up once, not for each of the screen's 1152 cells: on the BUSY Bar the lookups were most
  // of the time a screen change took (Dec 1, measured: about 0.7 s of 0.9).
  const soilKeys = (v.level > 0 ? look.deep : look.soil).map((c) => pal.key(c));
  const topKeys = look.topsoil.map((c) => pal.key(c));
  const stoneKeys = look.stone.map((c) => pal.key(c));
  const stoneBits = colony.stone.bits;
  for (let ly = 0, k = 0; ly < VIEW_H; ly += 1) {
    const y = y0 + ly;
    if (y < TOPSOIL) {
      k += VIEW_W;
      continue;
    }
    for (let lx = 0, i = y * W + x0; lx < VIEW_W; lx += 1, k += 1, i += 1) {
      // hash(), written out here: a screen's worth of calls is slow on the BUSY Bar.
      let h = (colony.seed ^ Math.imul(i + 1, 0x9e3779b1)) | 0;
      h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
      h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
      const r = ((h ^ (h >>> 16)) >>> 0) / 4294967296;
      if (y === TOPSOIL) ground[k] = topKeys[r < 0.82 ? 0 : 1];
      else if ((stoneBits[i >> 3] & (1 << (i & 7))) !== 0) ground[k] = stoneKeys[r < 0.6 ? 0 : 1];
      else ground[k] = soilKeys[r < g1 ? 0 : r < g2 ? 1 : r < g3 ? 2 : 3];
    }
  }
  // The screen's own features, over its soil only.
  const extra = themeColors(look, theme);
  const salt = colony.seed ^ Math.imul(v.screen * 2 + v.level + 1, 0x51ed27);
  decorate(theme, look, extra, (k) => hash(salt, k), (lx, ly, color) => {
    if (lx < 0 || lx >= VIEW_W || ly < 0 || ly >= VIEW_H) return;
    const y = y0 + ly;
    if (y <= TOPSOIL || colony.stone.has(at(x0 + lx, y))) return;
    ground[ly * VIEW_W + lx] = pal.key(color);
  });
  cached = { seed: colony.seed, look, screen: v.screen, level: v.level, pal, ground };
  return cached;
}

/** What the nest's picture shows that the colony's own life changes: when it changes, the picture is due again. */
export function pictureKey(c: Colony): string {
  return [c.cells, c.nest.rooms.length, Math.floor(c.eggs), Math.floor(c.larvae + c.pupae), Math.floor(c.food), Math.round(c.workers * ASLEEP_SHARE), c.nest.heaps.join(","), dayOf(c)].join("|");
}

/** The record of a day, or of the nearest day before it that has one (old records are thinned out). */
function recordFor(colony: Colony, day: number): DayRecord {
  let found = colony.days[0];
  for (const record of colony.days) if (record.day <= day) found = record;
  return found;
}

/** Whether a room lies on the screen in view (a chamber never crosses a screen's edge). */
const roomShows = (room: Room): boolean => local(at(room.x0, room.floor)) >= 0;

/** The picture of the screen in view as an XPM2 text. */
export function picture(colony: Colony, look: Look, extras: Extras = {}): string {
  const nest = colony.nest;
  const until = extras.day ?? Infinity;
  const today = extras.day ?? dayOf(colony);
  const base = groundOf(colony, look);
  const pal = base.pal;
  // A copy of the bare ground, then the tunnels and what lies in them on top.
  const grid = base.ground.slice();
  const dug = nest.dug;
  const isOpen = (i: number): boolean => dug[i] >= 0 && dug[i] <= until;
  const x0 = left();
  const y0 = top();
  const set = (x: number, y: number, color: string): void => {
    const k = local(at(x, y));
    if (x >= 0 && x < W && k >= 0) grid[k] = pal.key(color);
  };
  const floorKey = pal.key(look.floor);
  const tunnelKey = pal.key(look.tunnel);
  const packedKeys = [pal.key(look.packed[0]), pal.key(look.packed[1])];
  const end = dug.length;
  const walkBits = nest.walk.bits;
  for (let ly = Math.max(0, TOPSOIL - y0), k0 = ly * VIEW_W; ly < VIEW_H; ly += 1, k0 += VIEW_W) {
    const row = at(x0, y0 + ly);
    for (let lx = 0; lx < VIEW_W; lx += 1) {
      const i = row + lx;
      const d = dug[i];
      if (d < 0 || d > until) continue;
      const below = i + W;
      const onFloor = below >= end || dug[below] < 0 || dug[below] > until;
      grid[k0 + lx] = onFloor && (walkBits[i >> 3] & (1 << (i & 7))) !== 0 ? floorKey : tunnelKey;
    }
  }
  // Soil filled in lately shows freshly packed for a while: the few such cells, rather than a look-up for every cell of
  // soil (that was a large part of a screen change on the BUSY Bar).
  nest.packed.forEach((p, i) => {
    if (p > until || today - p >= 12 || colony.stone.has(i)) return;
    const d = dug[i];
    if (d >= 0 && d <= until) return;
    const k = local(i);
    if (k >= 0 && yOfCell(i) >= TOPSOIL) grid[k] = packedKeys[today - p < 5 ? 0 : 1];
  });

  // What the colony was like that day: today, or the day the time-lapse shows.
  const record = extras.day !== undefined ? recordFor(colony, extras.day) : null;
  const ants = record ? record.ants : Math.floor(colony.workers);
  const eggs = record ? Math.round(record.young * 0.35) : Math.floor(colony.eggs);
  const youngRest = record ? record.young - eggs : Math.floor(colony.larvae + colony.pupae);
  const pupaShare = record ? 0.4 : colony.pupae / Math.max(1, colony.larvae + colony.pupae);
  const food = record ? record.food : Math.floor(colony.food);

  // Chambers dug by that day (a chamber is dug from one end to the other, and filled in from its far end).
  const rooms = nest.rooms.filter((room) => isOpen(at(room.x0, room.floor)) && isOpen(at(room.x1, room.floor)));
  const byRole = (role: string): Room[] => rooms.filter((r) => r.role === role);
  const queenRoom = byRole("queen")[0];

  // The queen, and her eggs beside her.
  const spot = queenRoom !== undefined ? queenSpot(colony) : null;
  if (spot !== null && roomShows(queenRoom)) {
    const colors = extras.queenGold ? look.gold : look.queen;
    for (let k = 0; k < 6; k += 1) {
      const column = spot.dir > 0 ? k : 5 - k;
      const topCell = QUEEN_TOP[column];
      const bottom = QUEEN_BOTTOM[column];
      if (topCell !== ".") set(spot.x + k, spot.y - 1, topCell === "h" ? colors[0] : colors[1]);
      set(spot.x + k, spot.y, bottom === "h" ? colors[0] : colors[1]);
    }
  }

  // The young: eggs by the queen until there is a nursery to carry them to, larvae and pupae in the nurseries.
  const nurseries = byRole("nursery");
  const eggCells: number[] = [];
  if (queenRoom !== undefined && spot !== null) {
    const beside = spot.dir > 0 ? spot.x - 1 : spot.x + 6;
    const other = spot.dir > 0 ? spot.x + 6 : spot.x - 1;
    for (const x of [beside, beside - spot.dir, other, beside - 2 * spot.dir]) {
      if (x > queenRoom.x0 && x < queenRoom.x1) eggCells.push(at(x, queenRoom.floor));
    }
    eggCells.push(at(beside, queenRoom.floor - 1));
  }
  let eggsLeft = Math.min(eggs, nurseries.length > 0 ? 3 : 5);
  for (const c of eggCells) {
    if (eggsLeft <= 0) break;
    const k = local(c);
    if (isOpen(c)) {
      if (k >= 0) grid[k] = pal.key(EGG);
      eggsLeft -= 1;
    }
  }
  const nurseryEggs = nurseries.length > 0 ? Math.max(0, eggs - 3) : 0;
  // With a cocoon room the cocoons lie there, in a row; without one, among the grubs in the nurseries.
  const cocoonRooms = byRole("cocoon");
  const pupae = Math.max(0, Math.round(youngRest * pupaShare));
  const inNursery = cocoonRooms.length > 0 ? Math.max(0, youngRest - pupae) : Math.max(0, youngRest);
  const young = (k: number): string => (k < nurseryEggs ? EGG : cocoonRooms.length > 0 ? LARVA : hash(colony.seed, 900 + k - nurseryEggs) < pupaShare ? PUPA : LARVA);
  placeRows(nurseries, nurseryEggs + inNursery, young, isOpen, (c, color) => {
    const k = local(c);
    if (k >= 0) grid[k] = pal.key(color);
  });
  // A cocoon is two cells long, light at one end; a gap between them, and a second row on top when the floor is full.
  const cocoonFits = cocoonRooms.map((room) => 2 * Math.floor((room.x1 - room.x0) / COCOON_SPACING));
  const cocoonQuotas = shareOut(pupae, cocoonFits);
  cocoonRooms.forEach((room, r) => {
    if (!roomShows(room)) return;
    const perRow = Math.floor((room.x1 - room.x0) / COCOON_SPACING);
    for (let n = 0; n < cocoonQuotas[r]; n += 1) {
      const row = n < perRow ? 0 : 1;
      const x = room.x0 + 1 + (n % perRow) * COCOON_SPACING + row;
      const y = room.floor - row;
      if (x + 1 >= room.x1) continue;
      set(x, y, PUPA);
      set(x + 1, y, LARVA);
    }
  });

  // Food: seeds in the granaries when there are any, the rest in the pantries (a little by the queen while there is
  // no pantry). A granary's seeds are heaped: the second row lit on top.
  const pantries = byRole("pantry");
  const granaries = byRole("granary");
  const seeds = granaries.length > 0 ? Math.round(food * 0.4) : 0;
  const rest = food - seeds;
  const shown = pantries.length > 0 ? rest : Math.min(rest, 2);
  // Without a granary the pantries hold every kind; with one, only the fresh food (a leaf, a berry, a crumb).
  const bite = (k: number): string => {
    const kinds = granaries.length > 0 ? FOODS.length - 1 : FOODS.length;
    return FOODS[FOODS.length - kinds + Math.floor(hash(colony.seed, 400 + k) * kinds)];
  };
  placeRows(pantries.length > 0 ? pantries : queenRoom !== undefined ? [queenRoom] : [], Math.max(0, shown), bite, isOpen, (c, color) => {
    const k = local(c);
    if (k >= 0 && (grid[k] === floorKey || grid[k] === tunnelKey)) grid[k] = pal.key(color);
  }, pantries.length > 0 ? 0 : 1);
  placeRows(granaries, seeds, () => FOODS[0], isOpen, (c, color) => {
    const k = local(c);
    if (k < 0 || (grid[k] !== floorKey && grid[k] !== tunnelKey)) return;
    // A seed with another under it is lit on top.
    const below = k + VIEW_W;
    grid[k] = pal.key(below < grid.length && grid[below] === pal.key(color) ? FOOD_TOPS[0] : color);
  });

  // The rubbish room: a heap of husks and scraps that grows with the colony's days and workers.
  const middens = byRole("midden");
  const scraps = Math.round(4 + (record ? record.day : today) * 0.35 + ants * 0.04);
  const scrap = (k: number): string => {
    const r = hash(colony.seed, 700 + k);
    return r < 0.45 ? SCRAP : r < 0.7 ? look.heap : r < 0.88 ? look.topsoil[1] : look.stone[0];
  };
  placeRows(middens, scraps, scrap, isOpen, (c, color) => {
    const k = local(c);
    if (k >= 0 && (grid[k] === floorKey || grid[k] === tunnelKey)) grid[k] = pal.key(color);
  });

  // Ants asleep in the bedrooms, three cells each with a gap between them, shared out over all the bedrooms.
  const bedrooms = byRole("bedroom");
  const sleepers = Math.max(0, Math.round(ants * ASLEEP_SHARE) + (extras.sleepersShift ?? 0));
  const fits = bedrooms.map((room) => Math.floor((room.x1 - room.x0) / SLEEPER_SPACING));
  const quotas = shareOut(sleepers, fits);
  bedrooms.forEach((room, r) => {
    if (!roomShows(room)) return;
    for (let s = 0; s < quotas[r]; s += 1) {
      const x = room.x0 + 1 + s * SLEEPER_SPACING;
      const facing = hash(colony.seed, 300 + x) < 0.5 ? 1 : -1;
      const cells = facing > 0 ? [x + 2, x + 1, x] : [x, x + 1, x + 2];
      set(cells[0], room.floor, look.asleep[0]);
      set(cells[1], room.floor, look.asleep[1]);
      set(cells[2], room.floor, look.asleep[1]);
    }
  });

  // The base of the hill round each entrance (mound.ts), cell for cell as above ground: the hill goes on up from here.
  if (y0 === 0) {
    const colors = moundColors(look);
    for (const [x, y, shade] of moundBase(colony, view().screen, extras.day)) set(x, y, colors[shade]);
  }

  // Food dropped on the grass.
  for (const crumb of extras.crumbs ?? []) {
    // A little lump: three cells on the grass and one on top, lit on top. Bites are taken from the top down.
    const shown = Math.min(crumb.bites, LUMP.length);
    for (let k = 0; k < shown; k += 1) set(crumb.x + LUMP[k][0], GRASS - LUMP[k][1] - crumb.fall, (k === shown - 1 ? FOOD_TOPS : FOODS)[crumb.kind % FOODS.length]);
  }

  return xpm(grid, pal, VIEW_W, VIEW_H);
}

/**
 * Shares `count` things out over places that hold `fits` each, in proportion and never more than a place holds, so
 * that the chambers along a wide nest fill alike rather than the oldest first.
 */
export function shareOut(count: number, fits: readonly number[]): number[] {
  let room = 0;
  for (const f of fits) room += f;
  const total = Math.min(count, room);
  const quotas: number[] = [];
  let given = 0;
  let held = 0;
  for (const f of fits) {
    held += f;
    // Cumulative rounding: the shares add up to the total exactly.
    const upTo = room > 0 ? Math.round((total * held) / room) : 0;
    quotas.push(Math.min(f, upTo - given));
    given += quotas[quotas.length - 1];
  }
  return quotas;
}

/**
 * Lays `count` things (the color of each from `thing`) on the floors of some rooms, from the middle outward, then a
 * second row on top: each room gets its share of the things for the room it has, so the rooms along a wide nest fill
 * alike. Only rooms on the screen in view are drawn, but every room counts for the shares.
 */
function placeRows(rooms: Room[], count: number, thing: (k: number) => string, isOpen: (i: number) => boolean, put: (cell: number, color: string) => void, skipEnds = 0): void {
  // What each room holds, counted without listing its cells (only the rooms on the screen are listed).
  const room0 = (room: Room): number => Math.max(0, room.x1 - room.x0 - 1 - 2 * skipEnds);
  const room1 = (room: Room): number => Math.max(0, room.x1 - room.x0 - 3);
  const quotas = shareOut(count, rooms.map((room) => room0(room) + room1(room)));
  let k = 0;
  rooms.forEach((room, r) => {
    const first = k;
    k += quotas[r];
    if (!roomShows(room) || quotas[r] === 0) return;
    const order = slots(room);
    let n = 0;
    for (let row = 0; row < 2 && n < quotas[r]; row += 1) {
      for (const c of order) {
        if (n >= quotas[r]) break;
        const x = xOf(c);
        if (x <= room.x0 + skipEnds || x >= room.x1 - skipEnds) continue;
        // The second row only above something, and not in the outer columns of the dome.
        if (row === 1 && (x <= room.x0 + 1 || x >= room.x1 - 1)) continue;
        const cell = c - row * W;
        if (!isOpen(cell)) continue;
        put(cell, thing(first + n));
        n += 1;
      }
    }
  });
}

/** One row of letters, used again for every row of every picture. */
const row: string[] = [];
/** A picture of palette numbers as XPM2 text, the form the BUSY Bar draws. */
export function xpm(grid: Uint8Array, pal: Palette, width: number, height: number): string {
  const lines = pal.headerFor(width, height).slice();
  for (let y = 0, i = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1, i += 1) row[x] = LETTERS[grid[i]];
    row.length = width;
    lines.push(row.join(""));
  }
  return lines.join("\n");
}

