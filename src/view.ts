// Which screen of the colony's ground the front display shows: one of four along it, on the top level or the deep
// one, or above ground (the hill, hill.ts). Everything drawn on the front, and the ants on the move, belong to this
// screen; the colony itself (its digging, its numbers) lives on the whole ground. There is one view at a time, kept
// here.
//
// No device imports: the tests and tools set the view they need.
import { H, HOME, LEVELS, SCREENS, VIEW_H, VIEW_W, W, xOf, yOf } from "./nest.ts";

export interface View {
  /** Along the ground, from 0 (left) to SCREENS - 1. */
  readonly screen: number;
  /** -1 above ground (the hill), 0 the top level (with the sky and the grass), 1 the deep level. */
  readonly level: number;
}

/** The highest level the levels job of the wheel reaches: above ground, the hill. */
export const HIGHEST = -1;

/** The soil screens: four along the ground on each of two levels. */
export const SOIL_SCREENS = SCREENS * LEVELS;

/** A soil screen as one number, screen + 4 x level (the time-lapse's pictures use these), and back. */
export const placeOf = (v: View): number => v.screen + SCREENS * v.level;
export const viewOf = (place: number): View => ({ screen: place % SCREENS, level: Math.floor(place / SCREENS) });

/** Where the app opens a new colony: its home screen, on the top level. */
export const HOME_VIEW: View = { screen: HOME, level: 0 };

let current: View = HOME_VIEW;

export const view = (): View => current;

/** Shows another screen; a view off the ground is brought back onto it. */
export function setView(next: View): void {
  current = { screen: Math.max(0, Math.min(SCREENS - 1, next.screen)), level: Math.max(HIGHEST, Math.min(LEVELS - 1, next.level)) };
}

/** The ground's column and row at the view's top left. */
export const left = (): number => current.screen * VIEW_W;
export const top = (): number => current.level * VIEW_H;
export const deep = (): boolean => current.level > 0;
/** Above ground, the hill: no part of the ground's grid is on the screen. */
export const hill = (): boolean => current.level < 0;
export const onTop = (): boolean => current.level === 0;

/** Whether a column and row of the ground are on the screen in view. */
export function shows(x: number, y: number): boolean {
  const lx = x - current.screen * VIEW_W;
  const ly = y - current.level * VIEW_H;
  return lx >= 0 && lx < VIEW_W && ly >= 0 && ly < VIEW_H;
}

/** A ground cell's number on the screen in view (row by row, 72 a row), or -1 when it is off it. */
export function local(cell: number): number {
  if (cell < 0 || cell >= W * H) return -1;
  const lx = xOf(cell) - current.screen * VIEW_W;
  const ly = yOf(cell) - current.level * VIEW_H;
  return lx >= 0 && lx < VIEW_W && ly >= 0 && ly < VIEW_H ? ly * VIEW_W + lx : -1;
}

/**
 * Where an ant goes out of sight at the edge cell `cell`, and which screen it walks on into: beside it (a tunnel going
 * on at the side) or below or above (a shaft across the bottom or top row), with the cell just across the edge.
 * Null when the cell is no way off the screen.
 */
export function across(cell: number, floor: (i: number) => boolean): { view: View; entry: number } | null {
  const x = xOf(cell);
  const y = yOf(cell);
  const x0 = current.screen * VIEW_W;
  const y0 = current.level * VIEW_H;
  const { screen, level } = current;
  if (x === x0 && x > 0 && floor(cell - 1)) return { view: { screen: screen - 1, level }, entry: cell - 1 };
  if (x === x0 + VIEW_W - 1 && x < W - 1 && floor(cell + 1)) return { view: { screen: screen + 1, level }, entry: cell + 1 };
  if (y === y0 + VIEW_H - 1 && level < LEVELS - 1 && floor(cell + W)) return { view: { screen, level: level + 1 }, entry: cell + W };
  if (y === y0 && level > 0 && floor(cell - W)) return { view: { screen, level: level - 1 }, entry: cell - W };
  return null;
}

/** The view's name for the back display: "Screen 2 of 4, top level", "Screen 2 of 4, above ground". */
export function viewName(v: View = current): string {
  return `Screen ${v.screen + 1} of ${SCREENS}, ${v.level < 0 ? "above ground" : v.level > 0 ? "deep level" : "top level"}`;
}

