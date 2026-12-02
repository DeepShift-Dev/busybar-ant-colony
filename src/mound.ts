// The ant hill round each entrance, as a shape: how tall it is, how it slopes, and how each of its cells is shaded.
// Both screens that show it draw it from here, cell for cell: above ground (hill.ts) the whole hill, and the top level
// (picture.ts) its base, the bottom three rows (a play-test asked for the base to show on the screen below the hill).
// The two screens share a band: the sky's strip with its grass is rows 12 to 14 of the hill view and rows 0 to 2 of
// the top level, so row 14 - k there is row 2 - k here.
//
// No device imports: the tests draw it under Node.
import { type Colony, day as dayOf } from "./colony.ts";
import { GRASS, TOPSOIL, VIEW_W, at } from "./nest.ts";
import { hash } from "./random.ts";

/** The row of the hill view the sky strip's grass lands on: the ground line, low, so the words at the top stay clear. */
export const GROUND_ROW = 14;
/** The tallest a hill grows, in rows above the grass: its top stays below the words at the top of the screen. */
export const TALLEST = 8;
/** Rows of a hill's base the top level shows: the grass row and the two rows of sky above it. */
export const BASE_ROWS = GRASS + 1;

/**
 * A hill's height for so much soil carried up: it grows quickly at first, then slowly (a heap widens as it rises).
 * A new colony's is two or three rows; it takes months of digging to reach the tallest.
 */
export function hillHeight(soil: number): number {
  if (soil <= 0) return 0;
  return Math.min(TALLEST, Math.max(1, Math.round(Math.sqrt(soil) / 2.5)));
}

/** The hills on a screen: each entrance on it, its column on the screen, and its height (on `day`, if given). */
export function hillsOf(colony: Colony, screen: number, day?: number): { x: number; height: number }[] {
  const nest = colony.nest;
  const today = dayOf(colony);
  const share = day === undefined ? 1 : Math.min(1, (day + 1) / Math.max(1, today + 1));
  const hills: { x: number; height: number }[] = [];
  nest.entrances.forEach((ex, e) => {
    const lx = ex - screen * VIEW_W;
    if (lx < 0 || lx >= VIEW_W) return;
    const opened = nest.dug[at(ex, TOPSOIL)];
    if (opened < 0 || (day !== undefined && opened > day)) return;
    hills.push({ x: lx, height: hillHeight(nest.heaps[e] * share) });
  });
  return hills;
}

/** How high the ground stands at each column of the screen: the hills, rounded at the top, the grass between them. */
export function surface(hills: readonly { x: number; height: number }[]): number[] {
  const tops = new Array<number>(VIEW_W).fill(0);
  for (const { x, height } of hills) {
    if (height <= 0) continue;
    const half = 1.3 * height + 2;
    for (let dx = -Math.ceil(half); dx <= Math.ceil(half); dx += 1) {
      const c = x + dx;
      if (c < 0 || c >= VIEW_W) continue;
      const t = Math.abs(dx) / half;
      const h = Math.round(height * (1 - t ** 1.6));
      if (h > tops[c]) tops[c] = h;
    }
  }
  return tops;
}

/** How a hill's cell is shaded: plain soil, lit (facing the light at the top right), in shade, or the entrance's hole. */
export const PLAIN = 0;
export const LIT = 1;
export const SHADE = 2;
export const HOLE = 3;

/**
 * The shade of the hill's cell `k` rows above the grass at column `x` of `screen` (`tops` from surface()), or -1 where
 * there is no hill: rising to the right is lit, falling to the right in shade, with lit and dark crumbs here and there.
 */
export function moundShade(seed: number, screen: number, tops: readonly number[], x: number, k: number): number {
  const h = tops[x];
  if (h <= 0 || k > h) return -1;
  const leftH = x > 0 ? tops[x - 1] : 0;
  const rightH = x < VIEW_W - 1 ? tops[x + 1] : 0;
  const crumb = hash(seed, 2100 + (GROUND_ROW - k) * VIEW_W + x + screen * 2000);
  if (k === h && rightH < h) return LIT;
  if (k === h && leftH < h) return SHADE;
  if (crumb < 0.12) return SHADE;
  if (crumb > 0.9) return LIT;
  return PLAIN;
}

/**
 * The hills' base on the top level of `screen`: each cell as [x on the whole ground, row, shade], for the bottom
 * BASE_ROWS rows, with an entrance's hole where a low hill's top lies among them.
 */
export function moundBase(colony: Colony, screen: number, day?: number): [number, number, number][] {
  const hills = hillsOf(colony, screen, day);
  if (hills.length === 0) return [];
  const tops = surface(hills);
  const cells: [number, number, number][] = [];
  const x0 = screen * VIEW_W;
  for (let x = 0; x < VIEW_W; x += 1) {
    for (let k = 0; k < BASE_ROWS && k <= tops[x]; k += 1) {
      const shade = moundShade(colony.seed, screen, tops, x, k);
      if (shade >= 0) cells.push([x0 + x, GRASS - k, shade]);
    }
  }
  for (const { x, height } of hills) {
    if (height > 0 && height < BASE_ROWS) {
      const cell = cells.find(([cx, cy]) => cx === x0 + x && cy === GRASS - height);
      if (cell !== undefined) cell[2] = HOLE;
    }
  }
  return cells;
}

/**
 * A hill's colours, by shade (PLAIN, LIT, SHADE, HOLE): its soil, a lighter one for the lit side, the soil's lightest
 * shade for the side in shade, and the dark topsoil for the hole. Only the lit one is not among the top level's
 * colours already: its picture may use at most 32.
 */
export function moundColors(look: { readonly heap: string; readonly soil: readonly string[]; readonly topsoil: readonly string[] }): string[] {
  return [look.heap, lighter(look.heap), look.soil[3], look.topsoil[1]];
}

/** A colour a little lighter (k above 1) or darker (below), for the lit and shaded sides. */
export function shadeOf(color: string, k: number): string {
  const c = [1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(color.slice(i, i + 2), 16) * k))));
  return `#${c.map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}
export const lighter = (color: string): string => shadeOf(color, 1.2);
export const darker = (color: string): string => shadeOf(color, 0.78);
