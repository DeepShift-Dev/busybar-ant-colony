// The two ways the app plays the colony's days on the front display, a picture at a time: the time-lapse of its
// whole life (a held Start/Pause), and the catch-up that shows it growing through the time the app was closed. Both say on the display which day they show. The plans are pure; the player
// runs them.
//
// No device imports, so it can be tried outside the BUSY Bar.
import { type Colony, DAY_MIN, type DayRecord, advance } from "./colony.ts";
import { H, SCREENS, VIEW_H, VIEW_W, W } from "./nest.ts";
import { SOIL_SCREENS } from "./view.ts";
import { createTimer } from "./timer.ts";

/**
 * The time-lapse shows a picture this often (or as soon as the BUSY Bar can take one, if later), and the catch-up at
 * most every CATCH_UP_MS; a moment on the last one before the ants come back. A grown colony's picture takes the bar
 * about 0.3 s to make and 0.35 s to send (measured, Dec 1), the next being made while the last is sent.
 */
export const FRAME_MS = 420;
export const CATCH_UP_MS = 150;
export const HOLD_MS = 1500;
/** At most this many pictures, so any life plays in about 15 seconds. */
const MOST_FRAMES = 36;
/** The fewest pictures the time-lapse shows on one screen before it moves to another. */
export const MIN_STAY = 5;
/** A catch-up shorter than this (colony minutes) is run in one go, without a show. */
export const SHOW_FROM_MIN = 6 * 60;

/**
 * The time-lapse: the day it shows, the day record nearest before it (for the back display), and the picture it is
 * at. Each picture moves on the same number of days (the oldest records are thinned, so stepping by records ran
 * through the first months in a moment and crawled through the last), and none is ever skipped: two play-tests found
 * it uneven, and catching up a late picture by jumping ahead was part of that. The player keeps the pace even.
 */
export interface Lapse {
  index: number;
  day: number;
  frame: number;
  readonly frames: number;
  readonly last: number;
}

/** The day a picture of the time-lapse shows. */
export const lapseDay = (lapse: Pick<Lapse, "frames" | "last">, frame: number): number => Math.round((frame * lapse.last) / lapse.frames);

/** A time-lapse from the first day, or null when there is only one day to show. */
export function startLapse(days: readonly DayRecord[]): Lapse | null {
  const last = days[days.length - 1]?.day ?? 0;
  if (days.length < 2 || last < 1) return null;
  return { index: 0, day: days[0].day, frame: 0, frames: Math.min(MOST_FRAMES, last), last };
}

/** Moves the time-lapse on to its next picture. False when it already showed the last day. */
export function stepLapse(lapse: Lapse, days: readonly DayRecord[]): boolean {
  if (lapse.frame >= lapse.frames) return false;
  lapse.frame += 1;
  lapse.day = lapseDay(lapse, lapse.frame);
  while (lapse.index + 1 < days.length && days[lapse.index + 1].day <= lapse.day) lapse.index += 1;
  return true;
}

/**
 * The screen the time-lapse shows at each of its pictures: where the most was dug since the picture before (a
 * play-test asked to move between screens to show where progress is being made). It moves on only when another screen
 * dug at least half as much again, and stays at least MIN_STAY pictures on one, so it never flickers between two. Each
 * screen is a number, placeOf (view.ts); `start` is where it opens. One look at every dug cell, at the start.
 */
export function lapseScreens(dug: Int16Array, lapse: Pick<Lapse, "frames" | "last">, start: number): number[] {
  const frames = lapse.frames + 1;
  // The first picture showing a cell dug on each day: one read a cell below, instead of a search.
  const frameOf = new Uint8Array(lapse.last + 1);
  for (let d = 0, f = 0; d <= lapse.last; d += 1) {
    while (f < lapse.frames && lapseDay(lapse, f) < d) f += 1;
    frameOf[d] = f;
  }
  const counts = new Uint16Array(frames * SOIL_SCREENS);
  // Row by row and a screen at a time, so no cell needs a division to find its screen.
  for (let y = 0; y < H; y += 1) {
    const level = y >= VIEW_H ? SCREENS : 0;
    for (let s = 0; s < SCREENS; s += 1) {
      const place = level + s;
      for (let i = y * W + s * VIEW_W, end = i + VIEW_W; i < end; i += 1) {
        const d = dug[i];
        if (d >= 0) counts[frameOf[Math.min(d, lapse.last)] * SOIL_SCREENS + place] += 1;
      }
    }
  }
  const screens: number[] = [];
  let at = start;
  let since = 0;
  // At least MIN_STAY pictures on a screen: each move costs the bar about twice a picture's time.
  for (let f = 0; f < frames; f += 1) {
    const row = f * SOIL_SCREENS;
    let best = at;
    for (let v = 0; v < SOIL_SCREENS; v += 1) if (counts[row + v] > counts[row + best]) best = v;
    since += 1;
    if (best !== at && since >= MIN_STAY && counts[row + best] >= 3 && counts[row + best] >= 1.5 * counts[row + at]) {
      at = best;
      since = 0;
    }
    screens.push(at);
  }
  return screens;
}

/** The catch-up: colony minutes still to run, and whether "Skip ahead" asked for it. */
export interface CatchUp {
  left: number;
  readonly ahead: boolean;
}

export function planCatchUp(minutes: number, ahead = false): CatchUp {
  return { left: minutes, ahead };
}

/**
 * A catch-up's picture runs the colony for about RUN_MS of the bar's own time, an hour of the colony's at a time, and
 * at most MOST_A_PICTURE colony minutes, so the day counter is seen to move. It used to run two colony hours a
 * picture, with a third of a second between pictures: skipping three days took the bar about 20 seconds, nearly all of
 * it pictures and waiting (a play-test found skipping days sluggish; measured Dec 2). A press waits at most one
 * picture's time.
 */
export const RUN_MS = 250;
export const MOST_A_PICTURE = 2 * DAY_MIN;
const RUN_STEP = 60;

/** Runs a catch-up's next picture's worth of the colony's life (`now` is the bar's clock in ms). */
export function runSome(colony: Colony, catching: CatchUp, pace: number, now: () => number = Date.now): void {
  const start = now();
  let ran = 0;
  while (catching.left > 1e-6 && ran < MOST_A_PICTURE) {
    const step = Math.min(RUN_STEP, catching.left, MOST_A_PICTURE - ran);
    advance(colony, step, pace);
    catching.left -= step;
    ran += step;
    if (now() - start >= RUN_MS) break;
  }
}

// ---------------------------------------------------------------- playing them

/** What the player needs from the app. */
export interface Stage {
  readonly colony: () => Colony | null;
  /** Colony minutes per real minute. */
  readonly pace: () => number;
  /** A new picture is due: the nest as the player shows it now. */
  readonly redraw: () => void;
  /** A catch-up finished: the colony is up to date and goes on live. */
  readonly caughtUp: () => void;
  /** The time-lapse moves to another screen (placeOf, view.ts), where the colony grew most; null to keep the view. */
  readonly moveTo: ((screen: number) => void) | null;
  /** The screen in view (placeOf, view.ts), or -1 above ground (the time-lapse then stays there). */
  readonly here: () => number;
  /** The time-lapse stopped (the screen it ended on is kept then, and its ants come back), just before the redraw. */
  readonly lapseEnded?: () => void;
  /**
   * Whether a picture is still waiting to go to the displays behind the one on its way: the time-lapse waits, so no
   * picture is replaced unseen. (The next is made while the last one is on its way.)
   */
  readonly drawing?: () => boolean;
}

/** While the displays take a picture, the time-lapse looks again this often, and waits at most so long in all. */
const WAIT_STEP_MS = 20;
const WAIT_MOST_MS = 2000;

export interface Player {
  readonly lapse: Lapse | null;
  readonly catching: CatchUp | null;
  /** Plays the time-lapse from the first day; false when there is nothing to look back on yet. */
  playLapse(): boolean;
  stopLapse(): void;
  /** Plays `minutes` of the colony's life as a catch-up (`ahead` when "Skip ahead" asked for it). */
  catchUp(minutes: number, ahead?: boolean): void;
  /** Ends a catch-up at once: the days not yet replayed are skipped (the colony's clock moves to now). */
  skipCatchUp(): void;
  /** Stops everything, for leaving or a new colony. */
  stop(): void;
}

export function createPlayer(stage: Stage): Player {
  const timer = createTimer();
  let lapse: Lapse | null = null;
  let catching: CatchUp | null = null;
  /** Where the time-lapse shows each picture, or null to stay on the screen it started on. */
  let screens: number[] | null = null;

  /** Milliseconds the time-lapse has waited for the displays before its next picture. */
  let waited = 0;

  /**
   * The time-lapse's next picture, at an even pace: FRAME_MS after the last one began, or once the displays have taken
   * the last one if they are slower than that, so pictures never pile up and none is skipped.
   */
  const lapseTick = (): void => {
    const colony = stage.colony();
    if (colony === null || lapse === null) return;
    if (stage.drawing?.() === true && waited < WAIT_MOST_MS) {
      waited += WAIT_STEP_MS;
      timer.start(WAIT_STEP_MS, lapseTick);
      return;
    }
    const began = Date.now();
    waited = 0;
    if (!stepLapse(lapse, colony.days)) return player.stopLapse();
    const last = lapse.frame >= lapse.frames;
    const goTo = screens?.[Math.min(screens.length - 1, lapse.frame)];
    const moveTo = goTo !== undefined && goTo !== stage.here() ? stage.moveTo : null;
    if (moveTo !== null && goTo !== undefined) moveTo(goTo);
    else stage.redraw();
    // A moment on today before the ants come back.
    timer.start(last ? HOLD_MS : Math.max(WAIT_STEP_MS, FRAME_MS - (Date.now() - began)), lapseTick);
  };

  /** Milliseconds the catch-up has waited for the displays before its next picture. */
  let catchWaited = 0;

  /** The catch-up's next picture: as soon as the displays have taken the last one, at most every CATCH_UP_MS. */
  const catchUpTick = (): void => {
    const colony = stage.colony();
    if (colony === null || catching === null) return;
    if (stage.drawing?.() === true && catchWaited < WAIT_MOST_MS) {
      catchWaited += WAIT_STEP_MS;
      timer.start(WAIT_STEP_MS, catchUpTick);
      return;
    }
    catchWaited = 0;
    const began = Date.now();
    runSome(colony, catching, stage.pace());
    if (catching.left > 1e-6) {
      stage.redraw();
      timer.start(Math.max(WAIT_STEP_MS, CATCH_UP_MS - (Date.now() - began)), catchUpTick);
      return;
    }
    catching = null;
    colony.at = Date.now();
    stage.caughtUp();
  };

  const player: Player = {
    get lapse() {
      return lapse;
    },
    get catching() {
      return catching;
    },
    playLapse() {
      const colony = stage.colony();
      const here = stage.here();
      lapse = colony === null ? null : startLapse(colony.days);
      waited = 0;
      if (colony === null || lapse === null) return false;
      // Above ground the time-lapse stays on the hill; below, it goes where the colony grew.
      screens = here >= 0 && stage.moveTo !== null ? lapseScreens(colony.nest.dug, lapse, here) : null;
      if (screens !== null && screens[0] !== here && stage.moveTo !== null) stage.moveTo(screens[0]);
      timer.start(FRAME_MS * 2, lapseTick);
      stage.redraw();
      return true;
    },
    stopLapse() {
      if (lapse === null) return;
      lapse = null;
      screens = null;
      timer.cancel();
      stage.lapseEnded?.();
      stage.redraw();
    },
    skipCatchUp() {
      const colony = stage.colony();
      if (catching === null || colony === null) return;
      catching = null;
      timer.cancel();
      colony.at = Date.now();
      stage.caughtUp();
    },
    catchUp(minutes, ahead = false) {
      lapse = null;
      catching = planCatchUp(minutes, ahead);
      catchWaited = 0;
      timer.start(CATCH_UP_MS, catchUpTick);
      stage.redraw();
    },
    stop() {
      lapse = null;
      catching = null;
      timer.cancel();
    },
  };
  return player;
}
