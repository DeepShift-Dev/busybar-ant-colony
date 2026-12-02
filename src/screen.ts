// The app's one way to the displays. It keeps a single request in flight, sends only the elements that changed,
// takes away the ones a new frame no longer has, and sends a large frame in parts.
//
// A frame changes in one request, so the old and the new never show together: the elements the new frame no longer
// has go in the same request as the new ones, moved off the display (x OFF_X) under their own ids, and are cleared
// after, which shows nothing. The bar has no way to remove an element inside a draw request, and changing an element
// into another type under the same id is refused, so each goes as it was last sent, only moved.
//
// A request can be refused. Firmware 1.5.1 answers 409 to every draw and clear of an app while a BUSY or custom timer
// runs or is paused (its timer screen then holds the displays). Nothing breaks: the newest frame is kept and sent
// again, after a clear and whole, every RETRY_MS until the bar takes it. Refusals are expected, so they are not
// reported; any other failure is reported once until a request goes through again.
//
// Firmware 1.3.1 takes an app's elements away on a short Back, also when the app stays open (every short Back here:
// it follows an ant). The app then calls reset(): the next frame is sent whole, with no clear first (a clear would show
// the bar's empty "Loading..." screen for a moment and restart the sky), what it no longer has moved off and cleared
// as in any swap; on 1.3.1 drawing it all puts back what the bar took. A request the reset overtook, refused because
// its elements are gone, is sent again at once and not reported.
import type { DisplayClearParams, DisplayDrawParams } from "@busy-app/busy-lib";
import { createTimer } from "./timer.ts";

export type Element = NonNullable<DisplayDrawParams["elements"]>[number];

/** The two calls the screen makes: the app's device client (shared/device.ts), or a stand-in in the tests. */
export interface Displays {
  DisplayDraw(params: DisplayDrawParams): Promise<void>;
  DisplayClear(params?: DisplayClearParams): Promise<void>;
}

/** The most elements sent in one request: a bigger one can run the app out of memory. */
const MOST_AT_ONCE = 20;
/** Where an element going away is moved, in the same request as the new frame, before it is cleared. */
export const OFF_X = -1000;
/** How long a frame the bar did not take waits before it is sent again. */
export const RETRY_MS = 5000;

/** Whether the bar refused a request because something of higher priority holds the displays. */
export function refused(err: unknown): boolean {
  if (err === null || typeof err !== "object") return false;
  const { status, message } = err as { status?: unknown; message?: unknown };
  return status === 409 || (typeof message === "string" && /low priority/i.test(message));
}

export interface Screen {
  /** Whether a frame is waiting to go behind the one on its way (a newer frame would replace it unseen). */
  readonly behind: boolean;
  /** Shows this frame. Frames asked for while one is being sent, or while a refused one waits, are skipped, except the newest. */
  show(frame: readonly Element[]): void;
  /** The displays may have lost the app's elements: the next frame is sent whole (no clear first). */
  reset(): void;
  /** Stops sending. */
  close(): void;
}

/**
 * Whether two elements draw the same. A picture is compared by its data alone, never turned into text: the
 * pictures are the biggest things the app holds, and a JSON copy of each would double them.
 */
function same(a: Element, b: Element): boolean {
  if (a === b) return true;
  if (a.type === "xpmbitmap" && b.type === "xpmbitmap") {
    return a.data === b.data && a.x === b.x && a.y === b.y && a.z_index === b.z_index && a.display === b.display && a.align === b.align;
  }
  return JSON.stringify(a) === JSON.stringify(b);
}

export function createScreen(app: string, displays: Displays, report: (err: unknown) => void): Screen {
  /** What the displays show, as far as the app knows: element id to the element last sent. */
  let shown = new Map<string, Element>();
  let wanted: readonly Element[] | null = null;
  let busy = false;
  let closed = false;
  let clearFirst = false;
  /** After a reset: the next frame goes whole, every element drawn again whether or not it changed. */
  let whole = false;
  /** From a failed request until one goes through: a run of the same failure is reported once. */
  let failing = false;
  /** Counts resets, so a request can tell that one overtook it. */
  let resets = 0;
  const retry = createTimer();

  async function send(frame: readonly Element[], at: number): Promise<void> {
    if (clearFirst) {
      clearFirst = false;
      shown = new Map();
      await displays.DisplayClear({ application_name: app });
    }
    const next = new Map<string, Element>();
    const changed: Element[] = [];
    for (const element of frame) {
      next.set(element.id, element);
      const before = shown.get(element.id);
      if (whole || before === undefined || !same(before, element)) changed.push(element);
    }
    // The elements going away, moved off the display, lead the first request; the new ones follow in it, and in the
    // next requests when they do not all fit: the old frame is gone at once, and the new one never mixes with it.
    const gone: string[] = [];
    const parts: Element[] = [];
    shown.forEach((element, id) => {
      if (next.has(id)) return;
      gone.push(id);
      parts.push({ ...element, x: OFF_X });
    });
    for (const element of changed) parts.push(element);
    for (let at = 0; at < parts.length; at += MOST_AT_ONCE) {
      await displays.DisplayDraw({ application_name: app, priority: 50, elements: parts.slice(at, at + MOST_AT_ONCE) });
    }
    // They are off the display already, so this shows nothing.
    if (gone.length > 0) await displays.DisplayClear({ application_name: app, element_ids: gone });
    // After a reset the displays are unknown again, whatever this request did.
    if (at === resets) {
      shown = next;
      whole = false;
    }
  }

  async function pump(): Promise<void> {
    if (busy || retry.pending) return;
    busy = true;
    while (wanted !== null && !closed) {
      const frame = wanted;
      wanted = null;
      const at = resets;
      try {
        await send(frame, at);
        failing = false;
      } catch (err) {
        // The displays are in an unknown state now: the newest frame goes again later, after a clear.
        clearFirst = true;
        if (wanted === null) wanted = frame;
        // Not worth a word when the app is closing: firmware 1.3.1 takes the app's elements away on Back, and
        // removing one of them again is refused.
        if (closed) break;
        // Overtaken by a reset (the same refusal, with the app staying open): sent again now, whole.
        if (at !== resets) continue;
        if (!failing && !refused(err)) report(err);
        failing = true;
        retry.start(RETRY_MS, () => void pump());
        break;
      }
    }
    busy = false;
  }

  return {
    get behind() {
      return wanted !== null;
    },
    show(frame: readonly Element[]): void {
      wanted = frame;
      void pump();
    },
    reset(): void {
      whole = true;
      resets += 1;
    },
    close(): void {
      closed = true;
      retry.cancel();
    },
  };
}
