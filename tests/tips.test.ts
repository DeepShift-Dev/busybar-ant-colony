// The tip cards' faces (src/front.ts, src/buttons.ts): each card pictures the button it teaches in the 12x16 corner on
// the left, in the shared pictures and colours of every app, above the plate that covers the moving colony, and its
// two lines fit the 56 px beside the picture (x 15 to x 70), measured with the bar's own `small` font; the two cards that
// teach no control (the colony grows; its pace) have no picture and start at the left. On every card,
// the "New colony?" card too, a control's name is in button blue and the rest in the line's colour. Run: npm test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BUTTON_BLUE, type Button, advance, buttonPicture, controlParts } from "../src/buttons.ts";
import { ASK_LINES, CARD_ANTS_ROWS, CARD_ANTS_Y, HINTS, HINT_CARDS, HINT_TEXT_X, STARTING_LINES, askFront, catchingFront, catchingLines, hintFront } from "../src/front.ts";
import type { Element } from "../src/screen.ts";

/** How wide a text comes out in the bar's `small` font, from busy-lib's own table of advances. */
function smallWidth(text: string): number {
  const raw = JSON.parse(readFileSync(new URL("../node_modules/@busy-app/busy-lib/dist/Utils/font/maps/small.json", import.meta.url), "utf8")).fonts.small;
  const table: [number, number, number][] = [];
  let prev = raw.firstCode;
  for (let i = 0; i < raw.runs.length; i += 5) {
    const first = prev + raw.runs[i];
    const last = first + raw.runs[i + 1];
    table.push([first, last, raw.runs[i + 2]]);
    prev = last;
  }
  let w = 0;
  for (const ch of text) w += table.find(([a, b]) => a <= ch.charCodeAt(0) && ch.charCodeAt(0) <= b)?.[2] ?? raw.fallback[0];
  return w - 1;
}

/** The picture's rows and colours, read back from its XPM2 data. */
function xpm(data: string): { rows: string[]; colors: Map<string, string> } {
  const lines = data.split("\n");
  const [w, h, n] = lines[1].split(" ").map(Number);
  const colors = new Map(lines.slice(2, 2 + n).map((line) => [line[0], line.slice(4)] as [string, string]));
  const rows = lines.slice(2 + n);
  assert.equal(rows.length, h);
  for (const row of rows) assert.equal(row.length, w);
  return { rows, colors };
}

test("every card's two lines fit beside the picture", () => {
  assert.equal(HINT_TEXT_X, 15);
  for (const { button, control, effect } of HINTS) {
    const room = button === null ? 70 : 56;
    assert.ok(smallWidth(control) <= room, `"${control}" is ${smallWidth(control)} px`);
    assert.ok(smallWidth(effect) <= room, `"${effect}" is ${smallWidth(effect)} px`);
  }
});

test("the new colony's card fits the display", () => {
  for (const line of STARTING_LINES) assert.ok(smallWidth(line) <= 70, `"${line}" is ${smallWidth(line)} px`);
});

test("the catch-up's card counts the days up to today and fits the display, with nothing under it", () => {
  assert.deepEqual(catchingLines({ ahead: false, day: 203, to: 210 }), ["Catching up", "Day 204 of 211"]);
  assert.deepEqual(catchingLines({ ahead: true, day: 9, to: 14 }), ["Skipping ahead", "Day 10 of 15"]);
  // A colony years old, skipping ahead on top of a week away: still within the display.
  for (const line of catchingLines({ ahead: true, day: 1987, to: 1999 })) assert.ok(smallWidth(line) <= 70, `"${line}" is ${smallWidth(line)} px`);
  const card = catchingFront({ ahead: false, day: 3, to: 9 }, 100);
  assert.ok(card.every((e) => e.id === "h_plate" || e.id === "h_ants" || e.id.startsWith("h0") || e.id.startsWith("h1")), "the card alone: no sky, nest or colony ants");
  assert.ok(catchingFront({ ahead: false, day: 3, to: 9 }, 40).some((e) => e.id === "dimmer"), "and the dimmer over it");
  // The marching ants: the bar's own animation, above the plate, in the rows between the two lines of words (the
  // first line's letters reach row 6 at most, the second's start at row 10), and the strip is that tall.
  const ants = card.find((e) => e.id === "h_ants");
  const plate = card.find((e) => e.id === "h_plate");
  assert.ok(ants?.type === "animation" && ants.loop === true && ants.path === "animations/card_ants.anim");
  assert.ok((ants.z_index ?? 0) > (plate?.z_index ?? 0));
  assert.equal(ants.y, CARD_ANTS_Y);
  assert.ok(CARD_ANTS_Y >= 7 && CARD_ANTS_Y + CARD_ANTS_ROWS - 1 <= 9, "between the lines");
  const anim = readFileSync(new URL("../src/animations/card_ants.anim", import.meta.url));
  assert.ok(anim.length > 0 && anim.length < 64 * 1024, `the animation is there, and small (${anim.length} bytes)`);
});

test("each card pictures the button its words name", () => {
  const named = (control: string): Button | null => {
    if (control.startsWith("Turn")) return "turn";
    if (control === "Press Start") return "start";
    if (control === "Hold Start") return "holdStart";
    if (control.startsWith("Press OK")) return "ok";
    if (control === "Hold OK") return "hold";
    if (control === "Press Back") return "back";
    if (!/\b(Start|OK|Back|Turn)\b/.test(control)) return null;
    throw new Error(`no button named in "${control}"`);
  };
  assert.equal(HINT_CARDS, 7);
  assert.ok(HINTS.every((h) => h.button !== "hold"), "no card for a held OK: a new colony is started from the settings");
  for (const hint of HINTS) assert.equal(hint.button, named(hint.control), hint.control);
  // The first card says what the colony does by itself, the last where its pace is set; neither has a picture.
  assert.equal(HINTS[0].button, null);
  assert.match(`${HINTS[0].control} ${HINTS[0].effect}`, /grows/);
  // The time-lapse right after it: the app opens on today, so a held Start/Pause is the way to watch it grow.
  assert.equal(HINTS[1].button, "holdStart");
  assert.match(HINTS[1].effect, /grow/);
  assert.equal(HINTS[HINT_CARDS - 1].button, null);
  assert.match(`${HINTS[HINT_CARDS - 1].control} ${HINTS[HINT_CARDS - 1].effect}`, /Pace in Setup/);
  for (const card of [0, HINT_CARDS - 1]) {
    const elements = hintFront(card);
    assert.equal(elements.find((e) => e.id === "h_btn"), undefined);
    for (const e of elements.filter((e) => e.id === "h0" || e.id === "h1")) assert.equal(e.x, 1);
  }
});

test("the picture sits in the corner, above the plate, as high as the words, and the words start at x 15", () => {
  for (let card = 0; card < HINT_CARDS; card += 1) {
    if (HINTS[card].button === null) continue;
    const elements = hintFront(card);
    const plate = elements.find((e) => e.id === "h_plate");
    const picture = elements.find((e) => e.id === "h_btn");
    const words = elements.filter((e) => e.id === "h0" || e.id === "h1");
    assert.ok(plate && picture && words.length === 2);
    assert.equal(picture.type, "xpmbitmap");
    const z = (e: { z_index?: number }): number => e.z_index ?? 0;
    assert.ok(z(picture) > z(plate));
    for (const line of words) {
      assert.equal(z(picture), z(line));
      assert.equal(line.x, HINT_TEXT_X);
    }
    // The highest on the display: nothing in the front's frame lies over a card.
    assert.ok(Math.max(...elements.map(z)) === z(picture));
    const { rows } = xpm(String((picture as { data: string }).data));
    const x = Number(picture.x);
    const y = Number(picture.y);
    assert.ok(x >= 1 && x + rows[0].length <= 13, `card ${card}: x ${x}`);
    assert.ok(y >= 0 && y + rows.length <= 16, `card ${card}: y ${y}`);
  }
});

test("the six pictures are the shared ones, in the shared colours and places", () => {
  const GREY = "#B0B0B0";
  const WHITE = "#FFFFFF";
  const AMBER = "#FFB020";
  const expect: Record<Button, { lit: Record<string, string>; x: number; y: number; w: number; h: number }> = {
    turn: { lit: { "#": WHITE, o: GREY }, x: 1, y: 2, w: 11, h: 11 },
    ok: { lit: { "#": GREY, o: WHITE }, x: 1, y: 2, w: 11, h: 11 },
    hold: { lit: { "#": GREY, o: AMBER }, x: 1, y: 2, w: 11, h: 11 },
    start: { lit: { "#": GREY }, x: 1, y: 5, w: 12, h: 5 },
    holdStart: { lit: { "#": AMBER }, x: 1, y: 5, w: 12, h: 5 },
    back: { lit: { "#": GREY, "*": WHITE }, x: 3, y: 4, w: 7, h: 7 },
  };
  for (const [button, want] of Object.entries(expect) as [Button, (typeof expect)[Button]][]) {
    const picture = buttonPicture(button, 9);
    const { rows, colors } = xpm(String((picture as { data: string }).data));
    assert.equal(colors.get("."), "none", button);
    for (const [letter, colour] of Object.entries(want.lit)) assert.equal(colors.get(letter), colour, `${button} ${letter}`);
    assert.deepEqual([picture.x, picture.y, rows[0].length, rows.length], [want.x, want.y, want.w, want.h], button);
  }
  // The plate is wide and low, its front (bottom) edge the longest: never a tall shape.
  const plate = xpm(String((buttonPicture("start", 9) as { data: string }).data)).rows;
  assert.ok(plate[0].length / plate.length >= 2);
  assert.ok(plate[0].replace(/\./g, "").length < plate[plate.length - 1].replace(/\./g, "").length);
});

test("the width table the cards are laid out with is the bar's own small font", () => {
  for (let code = 32; code < 127; code += 1) {
    const letter = String.fromCharCode(code);
    assert.equal(advance(letter) - 1, smallWidth(letter), `"${letter}"`);
  }
});

/** The text parts of a card line, in order: their words, colours and x. */
function line(elements: Element[], id: string): { text: string; color: string; x: number }[] {
  return elements
    .filter((e) => e.type === "text" && (e.id === id || e.id.startsWith(`${id}_`)))
    .map((e) => ({ text: String((e as { text: string }).text), color: String((e as { color: string }).color), x: Number(e.x) }));
}

test("on every card a control's name is in button blue, the rest in the line's colour, side by side with no gap", () => {
  const cards: [Element[], string, string, number][] = [
    ...HINTS.map((hint, i) => [hintFront(i), hint.control, hint.effect, hint.button === null ? 1 : HINT_TEXT_X] as [Element[], string, string, number]),
    [askFront(), ASK_LINES[0], ASK_LINES[1], 1],
  ];
  let blue = 0;
  for (const [elements, top, bottom, x] of cards) {
    for (const [id, value, colour] of [["h0", top, "#FFFFFFFF"], ["h1", bottom, "#E6C48CFF"]] as const) {
      const parts = line(elements, id);
      // The parts spell the line, and each starts where the words before it end.
      assert.equal(parts.map((p) => p.text).join(" ").replace(/ :/g, ":"), value.replace(/ +/g, " "), value);
      const expected = controlParts(value);
      let at = x;
      let k = 0;
      for (const part of expected) {
        const trimmed = part.text.replace(/^ +/, "");
        at += advance(part.text.slice(0, part.text.length - trimmed.length));
        if (trimmed === "") continue;
        assert.equal(parts[k].x, at, `"${parts[k].text}" in "${value}"`);
        assert.equal(parts[k].color, part.control ? BUTTON_BLUE : colour, `"${parts[k].text}" in "${value}"`);
        if (part.control) blue += 1;
        at += advance(trimmed);
        k += 1;
      }
      assert.equal(k, parts.length);
      // Every line still fits: from its x to 1 px before the right edge.
      assert.ok(advance(value) - 1 <= 71 - x, `"${value}"`);
    }
  }
  // Each tip with a picture names its control on the top line, the OK card Turn on the bottom one too; the "New colony?"
  // card names Start and Back.
  assert.equal(blue, HINTS.filter((h) => h.button !== null).length + 1 + 2);
  assert.deepEqual(controlParts("Turn the wheel").map((p) => [p.text, p.control]), [["Turn", true], [" the wheel", false]]);
  assert.deepEqual(controlParts("Hold OK").map((p) => p.control), [true]);
  assert.deepEqual(controlParts("Start: yes  Back: no").filter((p) => p.control).map((p) => p.text), ["Start", "Back"]);
});
