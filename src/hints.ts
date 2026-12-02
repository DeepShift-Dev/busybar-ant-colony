// The first launch's tips: seven cards, a few seconds each: what the colony does by itself, one control and what it
// does on each of the next five, and last, where its pace is set. They follow each
// other by themselves, and a control moves on to the next card at once and does nothing else (a turn of the wheel
// counts once, however many clicks it sends); the last card ends them. Back puts them away and stays in the app. They
// count as seen only once the last card has shown or Back ended them: an app closed mid-cards shows them again next
// time. With "Show tips: Always" they show at every launch.
import { HINT_CARDS } from "./front.ts";
import { createTimer } from "./timer.ts";

/** How long each card stays when no control moves it on. */
export const CARD_MS = 2800;
/** A wheel turn this soon after a card came up does not move it on: the rest of one turn must not skip the next. */
export const TURN_GUARD_MS = 600;

export interface Hints {
  /** The card showing, or null. */
  readonly card: number | null;
  /** Shows the cards from the first, if they were never seen or `always`. */
  begin(always: boolean): void;
  /** A control used while a card shows: the next card, or the end after the last. A turn too soon counts for nothing. */
  step(turn: boolean): void;
  /** Back: puts them away, seen. */
  end(): void;
  /** The app is leaving: puts them away without counting them seen. */
  stop(): void;
}

export function createHints(seen: () => boolean, markSeen: () => void, draw: () => void, now: () => number = Date.now): Hints {
  const timer = createTimer();
  let card: number | null = null;
  let shownAt = 0;
  const finish = (): void => {
    if (card === null) return;
    card = null;
    timer.cancel();
    markSeen();
    draw();
  };
  const next = (): void => {
    if (card === null) return;
    if (card + 1 >= HINT_CARDS) return finish();
    card += 1;
    shownAt = now();
    timer.start(CARD_MS, next);
    draw();
  };
  return {
    get card() {
      return card;
    },
    begin(always) {
      if (!always && seen()) return;
      card = 0;
      shownAt = now();
      timer.start(CARD_MS, next);
    },
    step(turn) {
      if (card === null) return;
      if (turn && now() - shownAt < TURN_GUARD_MS) return;
      next();
    },
    end: finish,
    stop() {
      card = null;
      timer.cancel();
    },
  };
}
