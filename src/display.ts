// The app's displays as layers it keeps: the sky, the nest and the ant layer on the front, and the back display,
// which is made again only when what it says changes. One call shows them all through screen.ts.
import { type BackView, backOf, keyOf } from "./back.ts";
import { type FrontView, type SkyTime, antsOf, frontOf, nestOf, skyOf } from "./front.ts";
import type { Element, Screen } from "./screen.ts";

/** What changes from one frame to the next, besides the layers. */
export type Moment = Omit<FrontView, "sky" | "nest" | "ants"> & { readonly playing: boolean };

export interface Display {
  readonly ready: boolean;
  /** Whether a frame is waiting behind the one on its way to the displays. */
  readonly behind: boolean;
  sky(time: SkyTime): void;
  nest(picture: string): void;
  ants(picture: string): void;
  show(moment: Moment, story: BackView): void;
}

export function createDisplay(screen: Screen): Display {
  let sky: Element | null = null;
  let nest: Element | null = null;
  let ants: Element | null = null;
  let backKey = "";
  let back: Element[] = [];
  return {
    get ready() {
      return sky !== null && nest !== null;
    },
    get behind() {
      return screen.behind;
    },
    sky(time) {
      sky = skyOf(time);
    },
    nest(picture) {
      nest = nestOf(picture);
    },
    ants(picture) {
      ants = antsOf(picture);
    },
    show(moment, story) {
      if (sky === null || nest === null) return;
      const key = keyOf(story);
      if (key !== backKey) {
        backKey = key;
        back = backOf(story);
      }
      // The ants (and any visitor) are hidden while days are playing: they would walk through the past.
      const live = !moment.playing;
      screen.show([...frontOf({ ...moment, sky, nest, ants: live ? ants : null, clouds: live ? moment.clouds : 0, rain: live ? moment.rain : null }), ...back]);
    },
  };
}
