// The app's settings. They are read when the app starts and again every few seconds, so a change made on the
// BUSY Bar or its web page shows without a restart.
import { loadValues } from "@shared/settings";
import { createTimer } from "./timer.ts";

export type LookName = "sand" | "earth";
export type Sky = "time" | "day" | "night";

export interface Config {
  readonly look: LookName;
  readonly sky: Sky;
  /** How bright the picture is, in percent. */
  readonly light: number;
  /** Colony minutes per real minute: 1, 24 with "Pace: Quick" (a colony day an hour), 144 with "Rapid" (one every ten minutes). */
  readonly pace: number;
  /** "Sounds": a soft patter when food the person dropped lands, and a low note at the ends of the ground. */
  readonly sound: boolean;
  /** "Show tips: Always": the tips show at every launch, not only the first. */
  readonly tipsAlways: boolean;
  /** "Replay on open": once the colony has spread over all eight soil screens, each launch plays its life back. */
  readonly replay: boolean;
  /**
   * "Skip ahead": days the colony lives at once, each time the number is changed (store.ts keeps the last one carried
   * out). Null when the settings could not be read: then nothing is skipped, and nothing is marked as done.
   */
  readonly skip: number | null;
  /** "Tour the nest": how long the view stays on each busy screen before it moves on by itself, in ms; 0 for off. */
  readonly tour: number;
  /** "New colony" turned on (the app asks once, store.ts keeps that it did); null when the settings could not be read. */
  readonly newColony: boolean | null;
}

/** The most days "Skip ahead" takes: a big colony runs about a day a second, so past five the wait drags on (Dec 2). */
export const MOST_SKIP = 5;

/** "Tour the nest": how long the view stays on each busy screen, in ms; 0 is off. */
export const TOURS: Record<string, number> = { off: 0, "20s": 20000, "30s": 30000, "1m": 60000, "5m": 300000 };

/** Colony minutes per real minute for each pace. */
export const PACES: Record<string, number> = { natural: 1, quick: 24, rapid: 144 };

const LIGHT: Record<string, number> = { bright: 100, dim: 55, night: 28 };

export const DEFAULTS: Config = { look: "sand", sky: "time", light: 100, pace: 1, sound: false, tipsAlways: false, replay: false, skip: null, tour: 30000, newColony: null };

/** The settings as saved; null when the BUSY Bar did not answer. */
export async function loadConfig(): Promise<Config | null> {
  const values = await loadValues();
  if (values === null) return null;
  return {
    look: values.look === "earth" ? "earth" : "sand",
    sky: values.sky === "day" || values.sky === "night" ? values.sky : "time",
    light: LIGHT[String(values.brightness)] ?? 100,
    pace: PACES[String(values.pace)] ?? 1,
    sound: values.sound === true,
    tipsAlways: values.show_tips === "always",
    replay: values.replay === true,
    skip: typeof values.skip === "number" && Number.isFinite(values.skip) ? Math.max(0, Math.min(MOST_SKIP, Math.round(values.skip))) : 0,
    tour: TOURS[String(values.tour)] ?? 30000,
    newColony: values.new_colony === true,
  };
}

export function sameConfig(a: Config, b: Config): boolean {
  return a.look === b.look && a.sky === b.sky && a.light === b.light && a.pace === b.pace && a.sound === b.sound && a.tipsAlways === b.tipsAlways && a.replay === b.replay && a.skip === b.skip && a.tour === b.tour && a.newColony === b.newColony;
}

/** A change made on the web page shows within this long (the shared rule: within 5 s). */
const READ_EVERY_MS = 4000;

/**
 * Reads the settings now and every few seconds, and hands them to `use`: the first time whatever the reading gave
 * (the defaults when the BUSY Bar did not answer), then whenever they change. Returns a stop.
 */
export function watchConfig(use: (config: Config) => void, report: (err: unknown) => void): () => void {
  const timer = createTimer();
  let current: Config | null = null;
  let known = false;
  let stopped = false;
  const readNow = async (): Promise<void> => {
    try {
      const read = await loadConfig();
      if (stopped) return;
      if (current === null || (read !== null && (!known || !sameConfig(current, read)))) {
        current = read ?? DEFAULTS;
        known = read !== null;
        use(current);
      }
    } catch (err) {
      report(err);
    } finally {
      if (!stopped) timer.start(READ_EVERY_MS, () => void readNow());
    }
  };
  void readNow();
  return () => {
    stopped = true;
    timer.cancel();
  };
}
