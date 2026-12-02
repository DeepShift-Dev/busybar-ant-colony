// Above ground (a play-test asked for an ant hill that builds up over time, reached by scrolling up): the screen above the top
// level, reached with the wheel's levels job. The soil the ants carry up out of each entrance piles into a hill
// round it, small for a new colony and up to most of the screen's height for an old one, with the entrance at its
// top and a few ants going up and down it. The sky is the top level's own: its animated strip (with the grass along
// its foot) is moved down to the hill's ground line, and this picture paints the sky above it and the soil below.
//
// No device imports: the tests draw it under Node.
import type { SkyTime } from "./front.ts";
import type { Colony } from "./colony.ts";
import { VIEW_H, VIEW_W } from "./nest.ts";
import type { Crumb } from "./ants.ts";
import { FOODS, FOOD_TOPS, LUMP, type Look, Palette, hash, xpm } from "./picture.ts";
import { GROUND_ROW, HOLE, TALLEST, hillHeight, hillsOf, lighter, moundColors, moundShade, surface } from "./mound.ts";

export { GROUND_ROW, TALLEST, hillHeight, hillsOf, surface };
/** Where the sky strip (72x3) goes on the hill view, so its grass is the ground line. */
export const SKY_STRIP_Y = GROUND_ROW - 2;

/**
 * The sky above the strip, from the top of the screen down to the strip's own first shade (tools/make_art.py): a
 * little deeper the higher it goes.
 */
const SKY: Record<SkyTime, readonly [string, string, string]> = {
  dawn: ["#28386C", "#2E407C", "#344A8C"],
  day: ["#2E66AE", "#346EB6", "#3A76C6"],
  dusk: ["#3A1E4E", "#44255C", "#4E2C68"],
  night: ["#020410", "#030614", "#040718"],
};
const STAR = "#B4B8D0";

const pals = new Map<string, Palette>();

function paletteFor(look: Look, sky: SkyTime): Palette {
  const name = `${look.heap}:${sky}`;
  const known = pals.get(name);
  if (known !== undefined) return known;
  // One kept at a time (a look and a time of day), as for the soil's palettes.
  pals.clear();
  const pal = new Palette();
  for (const color of [...SKY[sky], STAR, ...moundColors(look), ...look.topsoil, ...look.soil.slice(1, 3)]) pal.key(color);
  pals.set(name, pal);
  return pal;
}

/**
 * The hill view's picture: the sky above the strip, the hills (lit from the top right: the right slope lighter, the
 * left darker, crumbs on top), each entrance a dark hole at a hill's top, and the soil under the grass. The rows of
 * the strip are left clear where no hill stands, for the sky's animation and its grass to show.
 */
export function hillPicture(colony: Colony, look: Look, sky: SkyTime, screen: number, day?: number, crumbs: readonly Crumb[] = []): string {
  const pal = paletteFor(look, sky);
  const grid = new Uint8Array(VIEW_W * VIEW_H);
  const skyKeys = SKY[sky].map((c) => pal.key(c));
  for (let y = 0; y < SKY_STRIP_Y; y += 1) {
    const key = skyKeys[y < 4 ? 0 : y < 8 ? 1 : 2];
    for (let x = 0; x < VIEW_W; x += 1) grid[y * VIEW_W + x] = key;
  }
  if (sky === "night" || sky === "dusk") {
    for (let n = 0; n < (sky === "night" ? 7 : 2); n += 1) {
      const x = Math.floor(hash(colony.seed, 1700 + n) * VIEW_W);
      const y = Math.floor(hash(colony.seed, 1800 + n) * (SKY_STRIP_Y - 2));
      grid[y * VIEW_W + x] = pal.key(STAR);
    }
  }
  // Under the grass: the topsoil, then soil.
  for (let y = GROUND_ROW + 1; y < VIEW_H; y += 1) {
    for (let x = 0; x < VIEW_W; x += 1) {
      const r = hash(colony.seed, 1900 + y * VIEW_W + x + screen * 2000);
      grid[y * VIEW_W + x] = pal.key(y === GROUND_ROW + 1 ? look.topsoil[r < 0.8 ? 0 : 1] : look.soil[r < 0.6 ? 1 : 2]);
    }
  }
  const hills = hillsOf(colony, screen, day);
  const tops = surface(hills);
  // The hill's colours by shade, the same as the top level draws its base in (mound.ts).
  const keys = moundColors(look).map((c) => pal.key(c));
  // The slopes: rising to the right is lit, falling to the right in shade (mound.ts, as the top level draws the base).
  for (let x = 0; x < VIEW_W; x += 1) {
    for (let k = 0; k <= tops[x]; k += 1) {
      const y = GROUND_ROW - k;
      if (y < 0) break;
      const shade = moundShade(colony.seed, screen, tops, x, k);
      grid[y * VIEW_W + x] = keys[shade];
    }
  }
  // Each entrance: a dark hole at its hill's top.
  for (const { x, height } of hills) {
    const y = GROUND_ROW - height;
    if (y >= 0 && x >= 0 && x < VIEW_W) grid[y * VIEW_W + x] = keys[HOLE];
  }
  // Food dropped on the top level's grass of this screen lies here too (asked for in a play-test), on the ground where it is.
  const food = new Set<number>();
  for (const crumb of crumbs) {
    if (crumb.bites <= 0 || crumb.fall > 0) continue;
    const lx = crumb.x - screen * VIEW_W;
    const shown = Math.min(crumb.bites, LUMP.length);
    for (let k = 0; k < shown; k += 1) {
      const x = lx + LUMP[k][0];
      if (x < 0 || x >= VIEW_W) continue;
      const y = GROUND_ROW - tops[x] - LUMP[k][1];
      const top = k === shown - 1;
      if (y < 0) continue;
      grid[y * VIEW_W + x] = pal.key((top ? FOOD_TOPS : FOODS)[crumb.kind % FOODS.length]);
      food.add(y * VIEW_W + x);
    }
  }
  // The strip's rows stay clear where no hill stands: the sky animation shows there, its grass on the ground line.
  for (let y = SKY_STRIP_Y; y <= GROUND_ROW; y += 1) {
    for (let x = 0; x < VIEW_W; x += 1) {
      const cell = y * VIEW_W + x;
      if (food.has(cell)) continue;
      if (GROUND_ROW - y > tops[x] || (tops[x] === 0 && y <= GROUND_ROW)) grid[cell] = 0;
    }
  }
  return xpm(grid, pal, VIEW_W, VIEW_H);
}

/** Ants on the hill: a few for each hill, more for a bigger colony. */
export function hillAntCount(colony: Colony, hills: number): number {
  return hills === 0 ? 0 : Math.min(3 * hills, Math.max(hills, Math.round(colony.workers / 45)));
}

/** Where the hill's ants are at `now`: each an [x, y, facing, carrying] for its head. */
function hillAntSpots(colony: Colony, screen: number, now: number): [number, number, number, boolean][] {
  const hills = hillsOf(colony, screen).filter((h) => h.height > 0);
  const tops = surface(hills);
  const count = hillAntCount(colony, hills.length);
  const spots: [number, number, number, boolean][] = [];
  for (let n = 0; n < count; n += 1) {
    const hill = hills[n % hills.length];
    const side = hash(colony.seed, 2300 + n) < 0.5 ? -1 : 1;
    const reach = Math.round(1.3 * hill.height + 3 + hash(colony.seed, 2400 + n) * 4);
    const period = 14000 + hash(colony.seed, 2500 + n) * 12000;
    const phase = ((now / period + hash(colony.seed, 2600 + n)) % 1 + 1) % 1;
    // Down the first half of the trip, back up the second.
    const out = phase < 0.5 ? phase * 2 : 2 - phase * 2;
    const x = hill.x + side * Math.round(out * reach);
    if (x < 1 || x >= VIEW_W - 1) continue;
    const y = GROUND_ROW - tops[x] - 1;
    if (y < 0) continue;
    spots.push([x, y, phase < 0.5 ? side : -side, phase < 0.5]);
  }
  return spots;
}

/**
 * Where the hill's ants are at `now`, as a short key: their picture is made again only when it changes (an ant moves
 * a pixel only every half second to three seconds, and the app looks ten times a second).
 */
export function hillAntsKey(colony: Colony, screen: number, now: number): string {
  return hillAntSpots(colony, screen, now).join(";");
}

/**
 * The ants on the hills at `now`: each walks from its hill's top down one side to the grass and back, at its own
 * pace, carrying a crumb of soil on the way down. Worked out from the time alone, so nothing is kept.
 */
export function hillAnts(colony: Colony, look: Look, screen: number, now: number): string {
  const pal = new Palette();
  const grid = new Uint8Array(VIEW_W * VIEW_H);
  for (const [x, y, facing, carrying] of hillAntSpots(colony, screen, now)) {
    grid[y * VIEW_W + x] = pal.key(look.ant[0]);
    grid[y * VIEW_W + x - facing] = pal.key(look.ant[2]);
    // Carrying soil out on the way down: a crumb held up over its head.
    if (carrying && y > 0) grid[(y - 1) * VIEW_W + x] = pal.key(lighter(look.heap));
  }
  return xpm(grid, pal, VIEW_W, VIEW_H);
}
