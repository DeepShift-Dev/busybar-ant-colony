// What goes on the front display: the sky (an animation the BUSY Bar plays by itself), clouds and rain while a
// shower passes, the nest (one picture of the screen in view), the ants on the move (one more picture over it, with
// any visitor), and over them, when asked for, a dimmer, the day the time-lapse shows, in the top right corner the
// locator (a small map of where the view is) or a few words answering a control, the first launch's hint cards and the
// "New colony?" card. The deep level's picture fills the display, over the sky. Above ground (the hill) the sky's strip
// sits lower. While the colony catches up for the time away, one card alone (catchingFront).
import { BUTTON_BLUE, type Button, buttonLine, buttonPicture, controlParts, tinyAdvance } from "./buttons.ts";
import { SKY_STRIP_Y } from "./hill.ts";
import { LOCATOR_W } from "./map.ts";
import { VIEW_H as H, VIEW_W as W } from "./nest.ts";
import type { Element } from "./screen.ts";

/** What lies over what on the front display. The nest's picture leaves the sky clear, so clouds and rain show. */
// The dimmer lies over everything, words and cards too, so the Night and Dim brightness dim them all alike.
const Z = { sky: 0, clouds: 1, rain: 2, nest: 3, ants: 4, spot: 5, label: 7, hint: 8, dimmer: 11 } as const;

export type SkyTime = "dawn" | "day" | "dusk" | "night";

/** The sky for an hour of the day: dawn 6-8, day 8-18, dusk 18-20, night the rest. */
export function skyTime(hour: number, setting: "time" | "day" | "night"): SkyTime {
  if (setting !== "time") return setting;
  if (hour >= 6 && hour < 8) return "dawn";
  if (hour >= 8 && hour < 18) return "day";
  if (hour >= 18 && hour < 20) return "dusk";
  return "night";
}

export function skyOf(time: SkyTime): Element {
  return { id: "sky", type: "animation", path: `animations/sky_${time}.anim`, loop: true, section: "default", x: 0, y: 0, align: "top_left", z_index: Z.sky };
}

/** The grey over the sky as a shower comes and goes: 1 to 3, thicker each step. */
const CLOUDS = ["", "#4A5266", "#3E4658", "#343A4A"] as const;
const CLOUD_ALPHA = ["", "50", "88", "B0"] as const;

/** Clouds over the two rows of sky (not the grass). */
export function cloudsOf(level: number): Element {
  const k = Math.max(1, Math.min(3, level));
  return { id: "clouds", type: "rectangle", x: 0, y: 0, width: W, height: 2, fill: "solid", fill_colors: [`${CLOUDS[k]}${CLOUD_ALPHA[k]}`], border_width: 0, align: "top_left", z_index: Z.clouds };
}

/** Rain falling through the sky onto the grass: an animation the BUSY Bar plays by itself, darker at night. */
export function rainOf(night: boolean): Element {
  return { id: "rain", type: "animation", path: `animations/${night ? "rain_night" : "rain"}.anim`, loop: true, section: "default", x: 0, y: 0, align: "top_left", z_index: Z.rain };
}

export function nestOf(picture: string): Element {
  return { id: "nest", type: "xpmbitmap", data: picture, x: 0, y: 0, align: "top_left", z_index: Z.nest };
}

/** The locator (map.ts) in the top right corner, over the scene. */
export function locatorOf(picture: string): Element {
  return { id: "locator", type: "xpmbitmap", data: picture, x: W - LOCATOR_W, y: 0, align: "top_left", z_index: Z.label };
}

export function antsOf(picture: string): Element {
  return { id: "ants", type: "xpmbitmap", data: picture, x: 0, y: 0, align: "top_left", z_index: Z.ants };
}

/** Brightness: black, partly see-through, over the whole front display. Null at full brightness. */
export function dimmerOf(light: number): Element | null {
  if (light >= 100) return null;
  const alpha = Math.round(((100 - light) / 100) * 255).toString(16).toUpperCase();
  return {
    id: "dimmer",
    type: "rectangle",
    x: 0,
    y: 0,
    width: W,
    height: H,
    fill: "solid",
    fill_colors: [`#000000${alpha.length < 2 ? `0${alpha}` : alpha}`],
    border_width: 0,
    align: "top_left",
    z_index: Z.dimmer,
  };
}

/** The spotlight's window: so many columns either side of the ant followed, and rows above and below it. */
const SPOT_HALF_W = 6;
const SPOT_HALF_H = 4;
/** The shade over the rest of the screen: black, a little under half see-through. */
const SPOT_SHADE = "#00000078";

/**
 * The spotlight on the ant followed (the marker chosen in a play-test): the rest of the screen is shaded, and a window
 * round the ant stays bright, its corners shaded too so it reads round. The bar draws no see-through colours inside a
 * picture, so the shade is rectangles round the window: above, below, left, right, and a pixel at each corner.
 */
export function spotOf(spot: { readonly x: number; readonly y: number }): Element[] {
  const x0 = Math.max(0, spot.x - SPOT_HALF_W);
  const x1 = Math.min(W - 1, spot.x + SPOT_HALF_W);
  const y0 = Math.max(0, spot.y - SPOT_HALF_H);
  const y1 = Math.min(H - 1, spot.y + SPOT_HALF_H);
  const shade = (id: string, x: number, y: number, width: number, height: number): Element[] =>
    width <= 0 || height <= 0 ? [] : [{ id, type: "rectangle", x, y, width, height, fill: "solid", fill_colors: [SPOT_SHADE], border_width: 0, align: "top_left", z_index: Z.spot }];
  return [
    ...shade("spot_top", 0, 0, W, y0),
    ...shade("spot_bottom", 0, y1 + 1, W, H - 1 - y1),
    ...shade("spot_left", 0, y0, x0, y1 - y0 + 1),
    ...shade("spot_right", x1 + 1, y0, W - 1 - x1, y1 - y0 + 1),
    // The window's corners, where it is not cut off by the screen's edge.
    ...(spot.x - SPOT_HALF_W >= 0 && spot.y - SPOT_HALF_H >= 0 ? shade("spot_c0", x0, y0, 1, 1) : []),
    ...(spot.x + SPOT_HALF_W < W && spot.y - SPOT_HALF_H >= 0 ? shade("spot_c1", x1, y0, 1, 1) : []),
    ...(spot.x - SPOT_HALF_W >= 0 && spot.y + SPOT_HALF_H < H ? shade("spot_c2", x0, y1, 1, 1) : []),
    ...(spot.x + SPOT_HALF_W < W && spot.y + SPOT_HALF_H < H ? shade("spot_c3", x1, y1, 1, 1) : []),
  ];
}

/** The day the time-lapse or the catch-up shows, on a dark plate in the top left corner. */
export function dayLabel(day: number): Element[] {
  const text = `DAY ${day + 1}`;
  return [
    { id: "lapse_plate", type: "rectangle", x: 0, y: 0, width: tinyAdvance(text) + 3, height: 6, fill: "solid", fill_colors: ["#000000D0"], border_width: 0, align: "top_left", z_index: Z.label },
    { id: "lapse_day", type: "text", text, font: "tiny", color: "#FFE6B4FF", x: 1, y: 0, align: "top_left", z_index: Z.label + 1 },
  ];
}

/**
 * A few words at the top right, for a moment: the wheel's way after OK ("TURN:
 * UP-DOWN", the control's name in button blue), or why a control cannot do its job just now. No plate behind them
 * (a play-test asked for a see-through background, at the top so they never cover a hill): white
 * letters with a dark shadow a pixel below. Tiny capitals are 4 px tall and start a pixel below y, so they take rows 1 to 4 and the shadow row 5.
 */
export function toastOf(text: string): Element[] {
  const elements: Element[] = [];
  // From the right: each part's right edge sits as far left of the line's as the words after it take.
  const parts = controlParts(text);
  let after = "";
  for (let k = parts.length - 1; k >= 0; k -= 1) {
    const words = parts[k].text.trim();
    if (words !== "") {
      const id = k === parts.length - 1 ? "toast_text" : `toast_text_${k}`;
      const trailing = parts[k].text.length - parts[k].text.trimEnd().length;
      const x = W - 2 - tinyAdvance(parts[k].text.slice(parts[k].text.length - trailing) + after);
      const color = parts[k].control ? BUTTON_BLUE : "#FFFFFFFF";
      elements.push({ id: `${id}_shade`, type: "text", text: words, font: "tiny", color: "#000000C0", x, y: 1, align: "top_right", z_index: Z.label });
      elements.push({ id, type: "text", text: words, font: "tiny", color, x, y: 0, align: "top_right", z_index: Z.label + 1 });
    }
    after = parts[k].text + after;
  }
  return elements;
}

// ---------------------------------------------------------------- the first launch's hints

/**
 * One control and what it does, a card each, with a picture of that button; first a card on what the colony does by
 * itself, and last one on its pace (a play-test asked for both), which teach no control and so picture none.
 */
export const HINTS: readonly { readonly button: Button | null; readonly control: string; readonly effect: string }[] = [
  { button: null, control: "Your colony grows", effect: "a little every day" },
  // Right after it, as the time-lapse is the one way to watch it grow (the app opens on today, with no show).
  { button: "holdStart", control: "Hold Start", effect: "to watch it grow" },
  { button: "start", control: "Press Start", effect: "to drop food" },
  { button: "turn", control: "Turn the wheel", effect: "to scroll across" },
  { button: "ok", control: "Press OK", effect: "Turn: up-down" },
  { button: "back", control: "Press Back", effect: "to follow an ant" },
  { button: null, control: "Faster or slower?", effect: "Set Pace in Setup" },
];
export const HINT_CARDS = HINTS.length;

/** Where a tip card's words start: right of the 12x16 corner that holds the button's picture. */
export const HINT_TEXT_X = 15;

/**
 * A card over the whole front display, from `x`: a line in white, and one under it in the colour of sand. A control's
 * name on either line ("Start", "Turn", "Hold OK"...) is in button blue, as in every app of the project.
 */
function card(top: string, bottom: string, x = 1): Element[] {
  return [
    { id: "h_plate", type: "rectangle", x: 0, y: 0, width: W, height: H, fill: "solid", fill_colors: ["#000000FF"], border_width: 0, align: "top_left", z_index: Z.hint },
    ...buttonLine("h0", top, "#FFFFFFFF", x, -1, "top_left", Z.hint + 1),
    ...buttonLine("h1", bottom, "#E6C48CFF", x, 17, "bottom_left", Z.hint + 1),
  ];
}

/**
 * A tip card: the button's picture in the corner, over the plate with the words (the colony moves on under it). A card
 * that teaches no control has no picture, and its words start at the left.
 */
export function hintFront(index: number): Element[] {
  const hint = HINTS[index] ?? HINTS[0];
  if (hint.button === null) return card(hint.control, hint.effect);
  return [...card(hint.control, hint.effect, HINT_TEXT_X), buttonPicture(hint.button, Z.hint + 1)];
}

/** The card the "New colony" setting opens, in the shared form of every app. The back display says more. */
export const ASK_LINES = ["New colony?", "Start: yes  Back: no"] as const;

export function askFront(): Element[] {
  return card(ASK_LINES[0], ASK_LINES[1]);
}

/** The card while a new colony is founded (its first days take the bar a few seconds): Start was answered at once. */
export const STARTING_LINES = ["New colony", "digging in..."] as const;

export function startingFront(): Element[] {
  return card(STARTING_LINES[0], STARTING_LINES[1]);
}

/** Where a catch-up is: whether "Skip ahead" asked for it, the day (from 0) the colony has reached, and the last. */
export interface Catching {
  readonly ahead: boolean;
  readonly day: number;
  readonly to: number;
}

/** The catch-up card's words: what is happening, and the day counting up to today (days counted from 1). */
export function catchingLines(c: Catching): readonly [string, string] {
  return [c.ahead ? "Skipping ahead" : "Catching up", `Day ${c.day + 1} of ${c.to + 1}`];
}

/**
 * The rows of the catch-up card free across the whole display, between its two lines of words: a line of little ants
 * marches along them (asked for in a play-test, to make the wait fun). The BUSY Bar plays them by itself (made by
 * tools/make_art.py, 72x3), so they keep walking smoothly while the app is busy running the days.
 */
export const CARD_ANTS_Y = 7;
export const CARD_ANTS_ROWS = 3;

/**
 * The card alone while the colony runs through the time the app was closed (a play-test found a show of one screen's
 * days tiresome), with the ants marching between its lines: no sky or nest under it, so nothing else is sent
 * meanwhile, and the dimmer over it.
 */
export function catchingFront(c: Catching, light: number): Element[] {
  const [top, bottom] = catchingLines(c);
  const ants: Element = { id: "h_ants", type: "animation", path: "animations/card_ants.anim", loop: true, section: "default", x: 0, y: CARD_ANTS_Y, align: "top_left", z_index: Z.hint + 1 };
  const dimmer = dimmerOf(light);
  return dimmer === null ? [...card(top, bottom), ants] : [...card(top, bottom), ants, dimmer];
}

/** Everything the front display shows at one moment. */
export interface FrontView {
  readonly sky: Element;
  /** Above ground, the hill: the sky's strip (and the rain) lower down, its grass on the hill's ground line. */
  readonly hill: boolean;
  readonly nest: Element;
  /** The ants on the move; null while the days are playing (they would walk through the past). */
  readonly ants: Element | null;
  /** Brightness, in percent. */
  readonly light: number;
  /** The day the time-lapse shows; null when live. */
  readonly day: number | null;
  readonly toast: string;
  /** The locator's picture while it shows (map.ts), or null. */
  readonly locator: string | null;
  readonly hintCard: number | null;
  /** Whether the "New colony?" card is showing. */
  readonly asking: boolean;
  /** Whether a new colony is being founded (its card shows over everything but the dimmer). */
  readonly starting: boolean;
  /** While the colony catches up (its card shows alone), else null. */
  readonly catching: Catching | null;
  /** Clouds over the sky, 0 (none) to 3, and rain falling ("day" or "night" drops) or null. */
  readonly clouds: number;
  readonly rain: "day" | "night" | null;
  /** The wheel met an end of the ground: the nest and ants sit this many pixels aside for a moment (-1, 0 or 1). */
  readonly nudge: number;
  /** Where on the screen the ant (or queen) followed is, for the spotlight; null when nobody is followed. */
  readonly spot: { readonly x: number; readonly y: number } | null;
}

export function frontOf(view: FrontView): Element[] {
  const elements: Element[] = [];
  // The sky stays on the deep level too, under its picture, which covers the whole display: taken away and back, its
  // animation would start again and be sent again, which made the time-lapse uneven as it moved between levels.
  const low = (e: Element): Element => (view.hill ? { ...e, y: SKY_STRIP_Y } : e);
  elements.push(low(view.sky));
  if (view.clouds > 0) elements.push(cloudsOf(view.clouds));
  if (view.rain !== null) elements.push(low(rainOf(view.rain === "night")));
  // A nudge moves the nest and the ants a pixel aside and back (the sign of an end, with sounds off as well).
  const aside = (e: Element): Element => (view.nudge === 0 ? e : { ...e, x: view.nudge });
  elements.push(aside(view.nest));
  if (view.ants !== null) elements.push(aside(view.ants));
  if (view.spot !== null && view.ants !== null) elements.push(...spotOf({ x: view.spot.x + view.nudge, y: view.spot.y }));
  const dimmer = dimmerOf(view.light);
  if (dimmer !== null) elements.push(dimmer);
  if (view.day !== null) elements.push(...dayLabel(view.day));
  if (view.toast !== "") elements.push(...toastOf(view.toast));
  else if (view.locator !== null) elements.push(locatorOf(view.locator));
  if (view.starting) elements.push(...startingFront());
  else if (view.asking) elements.push(...askFront());
  else if (view.hintCard !== null) elements.push(...hintFront(view.hintCard));
  return elements;
}
