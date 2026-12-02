// The "New colony?" card ("Start: yes  Back: no"), opened when "New colony" is turned on in the settings (it moved
// there from a held OK, which could be pressed by accident). Start/Pause starts a new colony, pressed or held; Back
// keeps the colony there is, and so does any other control, or nobody answering for a while. Nothing is lost until
// Start/Pause is pressed on it.
import type { Intent } from "./input.ts";
import { createTimer } from "./timer.ts";

/** How long the card waits for an answer before it closes by itself, keeping the colony. */
export const ASK_MS = 15000;

export interface Ask {
  /** Whether the card is showing. */
  readonly open: boolean;
  /** Shows the card. */
  ask(): void;
  /**
   * Answers the card with a control, if it is showing: Start/Pause starts over, anything else keeps the colony.
   * Returns whether the control was used up by the card.
   */
  answer(intent: Intent): boolean;
  /** Closes the card without a word (the app is leaving). */
  cancel(): void;
}

export function createAsk(startOver: () => void, draw: () => void): Ask {
  const timer = createTimer();
  let open = false;
  const close = (): void => {
    open = false;
    timer.cancel();
  };
  return {
    get open() {
      return open;
    },
    ask() {
      open = true;
      timer.start(ASK_MS, () => {
        open = false;
        draw();
      });
      draw();
    },
    answer(intent) {
      if (!open) return false;
      close();
      // Only Start/Pause says yes, pressed or held (a slow press is still a press; the card has no hold of its own).
      if (intent.kind === "food" || intent.kind === "lapse") startOver();
      draw();
      return true;
    },
    cancel: close,
  };
}
