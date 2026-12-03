// The short messages: a line on the back display for a few seconds ("Food dropped on the grass"), and in the corner of
// the front display for a moment either a few words, answering a control that cannot act just then ("ENOUGH FOOD") so
// no press goes unanswered, or the locator, the small map of where the view is. One replaces the other.
import { createTimer } from "./timer.ts";

const NOTE_MS = 4000;
const TOAST_MS = 1800;

export interface Messages {
  readonly note: string;
  readonly toast: string;
  /** Whether the locator shows. */
  readonly locator: boolean;
  /** Shows a line on the back display for NOTE_MS, or `ms`. */
  showNote(text: string, ms?: number): void;
  showToast(text: string): void;
  /** Shows the locator; `drawNow` false when the caller draws next anyway. */
  showLocator(drawNow?: boolean): void;
  cancel(): void;
}

export function createMessages(draw: () => void): Messages {
  const noteTimer = createTimer();
  const toastTimer = createTimer();
  let note = "";
  let toast = "";
  let locator = false;
  const corner = (drawNow = true): void => {
    toastTimer.start(TOAST_MS, () => {
      toast = "";
      locator = false;
      draw();
    });
    if (drawNow) draw();
  };
  return {
    get note() {
      return note;
    },
    get toast() {
      return toast;
    },
    get locator() {
      return locator;
    },
    showNote(text, ms = NOTE_MS) {
      note = text;
      noteTimer.start(ms, () => {
        note = "";
        draw();
      });
      draw();
    },
    showToast(text) {
      toast = text;
      locator = false;
      corner();
    },
    showLocator(drawNow = true) {
      toast = "";
      locator = true;
      corner(drawNow);
    },
    cancel() {
      noteTimer.cancel();
      toastTimer.cancel();
    },
  };
}
