// A map of the colony's whole ground for the back display: 144x8 pixels, each one 2 columns by 4 rows of the
// ground, light where the nest is open, with the screen in view brighter than the rest, so a glance says where the
// front display is along the nest and how far the colony has spread. The surface is a line along the top.
//
// No device imports: tests/back.test.ts runs this under Node.
import type { Colony } from "./colony.ts";
import { H, VIEW_H, VIEW_W, W } from "./nest.ts";
import type { View } from "./view.ts";

export const MAP_W = W / 2;
export const MAP_H = H / 4;
/** Map pixels a screen takes. */
const SCREEN_W = VIEW_W / 2;
const SCREEN_H = VIEW_H / 4;

/** Letters for the map's colors: soil, open and the surface, each out of view and in view. */
const COLORS = ["s c #1E1E1E", "S c #4A4A4A", "o c #8A8A8A", "O c #FFFFFF", "g c #3C3C3C", "G c #8C8C8C"];

let cache: { colony: Colony; cells: number; open: Uint8Array } | null = null;

/**
 * Which map pixels show open nest: 1 where any of four cells in it is open (both columns, its second and fourth
 * rows: a tunnel is two rows high, so it always crosses one of them). Worked out again only when the nest changes.
 */
export function openPixels(colony: Colony): Uint8Array {
  if (cache !== null && cache.colony === colony && cache.cells === colony.cells) return cache.open;
  const dug = colony.nest.dug;
  const open = new Uint8Array(MAP_W * MAP_H);
  for (let my = 0, k = 0; my < MAP_H; my += 1) {
    const a = (my * 4 + 1) * W;
    const b = (my * 4 + 3) * W;
    for (let mx = 0; mx < MAP_W; mx += 1, k += 1) {
      const x = mx * 2;
      if (dug[a + x] >= 0 || dug[a + x + 1] >= 0 || dug[b + x] >= 0 || dug[b + x + 1] >= 0) open[k] = 1;
    }
  }
  cache = { colony, cells: colony.cells, open };
  return open;
}

/** The map as XPM2 text, the screen in view `v` brighter (above ground, its stretch of the surface line). */
export function mapPicture(colony: Colony, v: View): string {
  const open = openPixels(colony);
  const x0 = v.screen * SCREEN_W;
  const y0 = v.level < 0 ? 0 : v.level * SCREEN_H;
  const rows = v.level < 0 ? 1 : SCREEN_H;
  const lines = ["! XPM2", `${MAP_W} ${MAP_H} ${COLORS.length} 1`, ...COLORS];
  const row: string[] = [];
  for (let my = 0, k = 0; my < MAP_H; my += 1) {
    const rowIn = my >= y0 && my < y0 + rows;
    for (let mx = 0; mx < MAP_W; mx += 1, k += 1) {
      const lit = rowIn && mx >= x0 && mx < x0 + SCREEN_W;
      row[mx] = open[k] === 1 ? (lit ? "O" : "o") : my === 0 ? (lit ? "G" : "g") : lit ? "S" : "s";
    }
    lines.push(row.join(""));
  }
  return lines.join("\n");
}

/** Whether the screen in view has any of the nest on it. */
export function viewDug(colony: Colony, v: View): boolean {
  const open = openPixels(colony);
  const y0 = v.level * SCREEN_H;
  for (let my = Math.max(1, y0); my < y0 + SCREEN_H; my += 1) {
    for (let mx = v.screen * SCREEN_W; mx < (v.screen + 1) * SCREEN_W; mx += 1) if (open[my * MAP_W + mx] === 1) return true;
  }
  return false;
}

// ---------------------------------------------------------------- the front display's locator

/** The locator's size: four screens across, three rows (above ground, the top level, the deep level), framed. */
export const LOCATOR_W = 21;
export const LOCATOR_H = 10;
/** A screen's cell on the locator, and the gap between cells. */
const CELL_W = 4;
const CELL_H = 2;
/**
 * Its colours: the frame, the screen in view, the sky above ground, the grass line between it and the top level, and
 * each level's soil, light where the nest has reached it and dark where it has not.
 */
const LOCATOR_COLORS = ["k c #000000", "@ c #FFFFFF", "h c #2C4C70", "g c #3C8A30", "T c #9A7848", "t c #3A2C1C", "D c #74583A", "d c #261C12"];

let reached: { open: Uint8Array; places: boolean[] } | null = null;

/** Whether the nest has reached each of the eight soil screens (top level first), from the map's open pixels. */
function placesReached(colony: Colony): boolean[] {
  const open = openPixels(colony);
  if (reached !== null && reached.open === open) return reached.places;
  const places: boolean[] = [];
  for (let level = 0; level < 2; level += 1) {
    for (let screen = 0; screen < 4; screen += 1) places.push(viewDug(colony, { screen, level }));
  }
  reached = { open, places };
  return places;
}

/**
 * The locator (asked for in a play-test, in place of "TOP 2 OF 4"): a small map of the four screens and three rows
 * that shows for a moment in the corner when the view moves, the screen in view white, the screens the nest has
 * reached lighter than the rest, and a line of grass between above ground and the top level. While days are playing
 * (`past`), the nest of that day is not known here, so no screen is shown as reached.
 */
let shownLocator: { places: boolean[]; screen: number; level: number; data: string } | null = null;

const NONE_REACHED = [false, false, false, false, false, false, false, false];

export function locatorPicture(colony: Colony, v: View, past = false): string {
  const places = past ? NONE_REACHED : placesReached(colony);
  const known = shownLocator;
  if (known !== null && known.places === places && known.screen === v.screen && known.level === v.level) return known.data;
  const rows: string[][] = [];
  for (let y = 0; y < LOCATOR_H; y += 1) rows.push(new Array<string>(LOCATOR_W).fill("k"));
  for (let row = 0; row < 3; row += 1) {
    const level = row - 1;
    const y0 = 1 + row * (CELL_H + 1);
    for (let screen = 0; screen < 4; screen += 1) {
      const x0 = 1 + screen * (CELL_W + 1);
      const here = v.screen === screen && v.level === level;
      const color = here ? "@" : level < 0 ? "h" : places[level * 4 + screen] ? (level === 0 ? "T" : "D") : level === 0 ? "t" : "d";
      for (let y = y0; y < y0 + CELL_H; y += 1) for (let x = x0; x < x0 + CELL_W; x += 1) rows[y][x] = color;
    }
  }
  // The ground line under the sky's row.
  for (let x = 1; x < LOCATOR_W - 1; x += 1) rows[1 + CELL_H][x] = "g";
  const data = ["! XPM2", `${LOCATOR_W} ${LOCATOR_H} ${LOCATOR_COLORS.length} 1`, ...LOCATOR_COLORS, ...rows.map((r) => r.join(""))].join("\n");
  shownLocator = { places, screen: v.screen, level: v.level, data };
  return data;
}
