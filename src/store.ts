// What the app keeps between launches: the colony, the screen in view, whether the hints were shown, and the last
// "Skip ahead" number carried out. The colony
// is written when the app is left, when the colony's day turns, and at most every half hour while the app runs: each
// write rewrites the BUSY Bar's flash, so not more often.
//
// Versions before the "New colony?" card also kept a colony number, from a setting that is gone now. The colony
// saved with it opens as it is, whatever its number, and the number is taken away when the colony is next saved.
import { type Colony, decode, encode } from "./colony.ts";
import type { View } from "./view.ts";

const COLONY = "colony";
const HINT = "hint";
/** The screen in view when the app was left: it opens there again. */
const VIEW = "view";
/**
 * Bites of food dropped since the colony was last saved, kept at once (a few letters) because an app stopped from
 * outside gets no word to save first: the next launch adds them to the colony's food lying on the grass.
 */
const FED = "fed";
/** The "Skip ahead" number last carried out: the colony skips again only when the setting differs from it. */
const SKIPPED = "skipped";
/** Whether the card was shown for "New colony" being on: it asks again only once the setting was off in between. */
const NEW_ASKED = "renew";
/** The colony number of earlier versions. */
const OLD_NUMBER = "number";

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Writes a value, unless it is already there (each write rewrites flash). `always` skips the look: a big value read
 * back to compare would be one more copy of it in the BUSY Bar's memory. */
function write(key: string, value: string, report: (err: unknown) => void, always = false): void {
  try {
    if (always || read(key) !== value) localStorage.setItem(key, value);
  } catch (err) {
    report(err);
  }
}

/** The saved colony, with any food dropped since it was saved; null when there is none, or it cannot be read. */
export function loadColony(): Colony | null {
  const text = read(COLONY);
  const colony = text === null ? null : decode(text);
  const fed = Number(read(FED) ?? 0);
  if (colony !== null && fed > 0 && fed < 1000) colony.dropped += fed;
  return colony;
}

/** Keeps the bites of food dropped since the colony was last saved (written only when it changed). */
export function saveFed(bites: number, report: (err: unknown) => void): void {
  write(FED, String(bites), report);
}

/** Saves the colony. `lying` is food still on the grass: it is carried in while nobody watches. */
export function saveColony(colony: Colony, lying: number, report: (err: unknown) => void): void {
  colony.dropped += lying;
  // The colony is written only when it is due (store's callers decide): it has changed by then.
  write(COLONY, encode(colony), report, true);
  colony.dropped -= lying;
  try {
    if (read(OLD_NUMBER) !== null) localStorage.removeItem(OLD_NUMBER);
    // The food kept since is in the colony now.
    if (read(FED) !== null) localStorage.removeItem(FED);
  } catch (err) {
    report(err);
  }
}

/** The screen in view when the app was left, as "screen,level"; null when none was saved. */
export function loadView(): View | null {
  const text = read(VIEW);
  if (text === null) return null;
  const [screen, level] = text.split(",").map(Number);
  return Number.isInteger(screen) && Number.isInteger(level) ? { screen, level } : null;
}

export function saveView(v: View, report: (err: unknown) => void): void {
  write(VIEW, `${v.screen},${v.level}`, report);
}

/** The "Skip ahead" number last carried out; 0 when none was (the setting's default). */
export function loadSkipped(): number {
  const n = Number(read(SKIPPED) ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export function saveSkipped(days: number, report: (err: unknown) => void): void {
  write(SKIPPED, String(days), report);
}

export function newColonyAsked(): boolean {
  return read(NEW_ASKED) === "1";
}

export function markNewColonyAsked(asked: boolean, report: (err: unknown) => void): void {
  write(NEW_ASKED, asked ? "1" : "0", report);
}

export function hintSeen(): boolean {
  return read(HINT) === "1";
}

export function markHintSeen(report: (err: unknown) => void): void {
  write(HINT, "1", report);
}
