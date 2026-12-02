// A small random source that can be saved and picked up again: the colony keeps its state as one number, so the
// time it catches up after a break comes out the same way whether it is caught up in one go or in pieces.
export type Random = () => number;

/** A random source over a state that lives in `holder.state` (mulberry32). */
export function randomOf(holder: { state: number }): Random {
  return (): number => {
    holder.state = (holder.state + 0x6d2b79f5) | 0;
    let t = holder.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const uniform = (rand: Random, low: number, high: number): number => low + rand() * (high - low);
export const chance = (rand: Random, p: number): boolean => rand() < p;
export const pick = <T>(rand: Random, list: readonly T[]): T => list[Math.floor(rand() * list.length) % list.length];

/** Roughly bell-shaped around 0, between -1 and 1. */
export const wobble = (rand: Random): number => (rand() + rand() + rand()) / 1.5 - 1;

/** A cell's own little random number, the same every time: for the grain of the soil and what lies where. */
export function hash(seed: number, i: number): number {
  let h = (seed ^ Math.imul(i + 1, 0x9e3779b1)) | 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
