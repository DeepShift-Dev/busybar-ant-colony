// What a control means. Pure, so the rules can be tested away from the bar.
//
//   Start        drop food                       OK        the wheel scrolls across, or up and down
//   Start held   play (or stop) the time-lapse   Wheel     scroll (or, following, the next ant)
//   Back         follow an ant, or stop following
//   Back held    leave (the bar's own way out; the app may not even hear it)
//
// A new colony is started from the settings ("New colony"), not a control, so it cannot be pressed by accident (asked
// for in a play-test).

export type Intent =
  | { readonly kind: "food" }
  | { readonly kind: "lapse" }
  | { readonly kind: "job" }
  | { readonly kind: "along"; readonly delta: number }
  | { readonly kind: "follow" }
  | { readonly kind: "leave" };

/** The part of a BUSY Bar input event the app reads. */
export interface InputEvent {
  readonly key: string;
  readonly action: string;
  readonly delta?: number;
}

/**
 * A button sends press, then short or long, then release. A press of Start/Pause, OK or Back counts once, slow or
 * quick (the shared rule: a held press is never lost):
 *   - Start/Pause: short drops food; held (long, 0.3 s in) plays the time-lapse, once, however long it is held.
 *   - OK: short switches the wheel's job; held, see createDecoder (a slow press still switches it, once).
 *   - Back: short follows an ant or stops following (chosen in a play-test); held leaves.
 * Repeats count for nothing here. Every click of the wheel counts.
 */
export function decode(event: InputEvent): Intent | null {
  if (event.key === "encoder") return event.delta ? { kind: "along", delta: event.delta } : null;
  if (event.key === "start" && event.action === "long") return { kind: "lapse" };
  if (event.key === "back" && event.action === "long") return { kind: "leave" };
  if (event.action !== "short") return null;
  if (event.key === "start") return { kind: "food" };
  if (event.key === "ok") return { kind: "job" };
  if (event.key === "back") return { kind: "follow" };
  return null;
}

/**
 * A reader of input events that also follows a held OK: let go, however long it was held, it switches the wheel's job,
 * once (a slow press is still a press, and OK has no hold of its own).
 */
export function createDecoder(): (event: InputEvent) => Intent | null {
  /** Whether OK is held past a short press. */
  let held = false;
  return (event) => {
    if (event.key === "ok") {
      if (event.action === "long") {
        held = true;
        return null;
      }
      if (event.action === "release") {
        const slow = held;
        held = false;
        return slow ? { kind: "job" } : null;
      }
      if (event.action === "press") held = false;
    }
    return decode(event);
  };
}
