// What the wheel does, and where it goes next. Pure, so the rules can be tested away from the bar.
//
// The wheel scrolls the view, across (along the four screens) or up and down (the hill, the top level, the deep level);
// OK switches the two. Back turns following one ant on (chosen in a play-test): then the wheel goes from ant to ant, and past
// the last ant on a screen the view moves on to the next screen with ants, along ANT_ROUTE, and follows its first
// (counter-clockwise, its last). At either end the wheel stays where it is, and the app shows it (the nudge).

/** Something that can be followed: an ant (its id) or the queen (id 0), and the column it is at. */
export interface Target {
  readonly id: number;
  readonly x: number;
}

/** Nobody is followed. */
export const NOBODY = -1;
export const QUEEN = 0;

export type WheelJob = "across" | "updown";
export const WHEEL_JOBS: readonly WheelJob[] = ["across", "updown"];

/** The way OK switches the wheel to. */
export function nextJob(job: WheelJob): WheelJob {
  return WHEEL_JOBS[(WHEEL_JOBS.indexOf(job) + 1) % WHEEL_JOBS.length];
}

/** The way's name at the top and on the back display's help line. */
export function jobName(job: WheelJob): string {
  return job === "across" ? "ACROSS" : "UP-DOWN";
}

/**
 * The order the ants job goes through the screens: the top level left to right, then the deep level right to left,
 * so each step is to a neighbouring screen. Each is [screen, level].
 */
export const ANT_ROUTE: readonly (readonly [number, number])[] = [[0, 0], [1, 0], [2, 0], [3, 0], [3, 1], [2, 1], [1, 1], [0, 1]];

/** The screens after (delta above 0) or before the one in view along ANT_ROUTE, nearest first; from a hill, its top screen first. */
export function antScreens(screen: number, level: number, delta: number): (readonly [number, number])[] {
  const at = ANT_ROUTE.findIndex(([s, l]) => s === screen && l === Math.max(0, level));
  if (at < 0) return [];
  // From a hill: the top screen under it, then on along the route.
  const from = level < 0 ? (delta > 0 ? at - 1 : at + 1) : at;
  const out: (readonly [number, number])[] = [];
  for (let k = from + (delta > 0 ? 1 : -1); k >= 0 && k < ANT_ROUTE.length; k += delta > 0 ? 1 : -1) out.push(ANT_ROUTE[k]);
  return out;
}


/**
 * The next ant on the screen, through a fixed order so that each comes once (ants walk past one another, and an order
 * by where they stand now would come back to one already shown): the order so far, with ants new to the screen added
 * at its end, left to right. An ant gone from the screen keeps its place but is passed over. `end`: past the last
 * (clockwise) or the first, where the view moves on to the next screen.
 */
export function stepInOrder(order: readonly number[], targets: readonly Target[], followed: number, delta: number): { order: number[]; followed: number; end: boolean } {
  const present = new Set(targets.map((t) => t.id));
  const known = new Set(order);
  const fresh = targets.filter((t) => !known.has(t.id)).sort((a, b) => a.x - b.x || a.id - b.id).map((t) => t.id);
  const next = [...order, ...fresh];
  const at = next.indexOf(followed);
  if (delta > 0) {
    for (let k = at + 1; k < next.length; k += 1) if (present.has(next[k])) return { order: next, followed: next[k], end: false };
  } else if (at > 0) {
    for (let k = at - 1; k >= 0; k -= 1) if (present.has(next[k])) return { order: next, followed: next[k], end: false };
  }
  return { order: next, followed: present.has(followed) ? followed : NOBODY, end: true };
}

/** One step either way from `at`, from `first` to `last`, or null at the end. */
export function stepPlace(at: number, delta: number, first: number, last: number): number | null {
  const next = at + (delta > 0 ? 1 : -1);
  return next < first || next > last ? null : next;
}

/**
 * The tour's next stop ("Tour the nest" in the settings, asked for in a play-test): the next screen along ANT_ROUTE
 * whose floor cells (`floors`, top level first, as floorsByScreen counts them) reach `least`, after the one in view
 * (from a hill, after its top screen), going round. Null when no other screen is busy.
 */
export function nextTourStop(floors: readonly number[], screen: number, level: number, least: number): readonly [number, number] | null {
  const here = ANT_ROUTE.findIndex(([s, l]) => s === screen && l === Math.max(0, level));
  for (let k = 1; k <= ANT_ROUTE.length; k += 1) {
    const [s, l] = ANT_ROUTE[(here + k) % ANT_ROUTE.length];
    if (s === screen && l === level) continue;
    if (floors[l * 4 + s] >= least) return [s, l];
  }
  return null;
}
