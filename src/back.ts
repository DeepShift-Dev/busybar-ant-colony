// What goes on the back display (160x80, gray; its right 12 px are the BUSY Bar's status bar): the colony's age
// and numbers, a map of its whole ground with the screen in view lit (map.ts), the story of the ant followed, the
// time-lapse's day with a chart of the ants day by day, what the "New colony?" card means, and which control does
// what.
import type { Ant } from "./ants.ts";
import { type Colony, DAY_MIN, type DayRecord, day, young } from "./colony.ts";
import { type WheelJob, jobName, nextJob } from "./follow.ts";
import type { Element } from "./screen.ts";

type BackFont = "small" | "bold";

function back(id: string, text: string, font: BackFont, color: string, x: number, y: number, align: "top_left" | "top_right" = "top_left"): Element {
  return { id, type: "text", display: "back", text, font, color, x, y, align };
}

const WHITE = "#FFFFFFFF";
const SOFT = "#FFFFFFB0";
const DIM = "#FFFFFF70";

/** Splits a sentence into lines of at most `width` letters. */
export function wrap(text: string, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    if (line.length > 0 && line.length + 1 + word.length > width) {
      lines.push(line);
      line = word;
    } else line = line.length > 0 ? `${line} ${word}` : word;
  }
  if (line.length > 0) lines.push(line);
  return lines;
}

// Rows of the back display, top to bottom. `small` capitals sit 2 px below their y and are 5 px tall, with 2 px of
// tails under them; `bold` capitals sit 2 px below their y and are 7 px tall.
const TITLE_Y = 0;
const BIG_Y = 9;
const LINE_Y = [20, 28, 36] as const;
const CHART_Y = 45;
const CONTROL_Y = [55, 63, 71] as const;

const CHART_W = 140;
const CHART_H = 10;
/** Columns a day at most, so a young colony's few days are not hairlines. */
const MOST_PER_DAY = 6;

/**
 * The chart's columns over the colony's whole life, day 1 on the left and today on the right: the height of each
 * column is the ants of its day (old records are thinned, so a day without one shows the record before it), and
 * the column of `markDay` (or none, at -1) is marked. A young colony gets wider columns with a gap between them.
 */
export function chartColumns(days: readonly DayRecord[], markDay: number): { heights: number[]; marked: boolean[] } {
  const span = (days[days.length - 1]?.day ?? 0) + 1;
  const per = Math.max(1, Math.min(MOST_PER_DAY, Math.floor(CHART_W / span)));
  let top = 10;
  for (const d of days) top = Math.max(top, d.ants);
  const heights: number[] = [];
  const marked: boolean[] = [];
  let k = 0;
  for (let x = 0; x < CHART_W; x += 1) {
    const dayAt = per > 1 ? Math.floor(x / per) : Math.floor((x * span) / CHART_W);
    if (days.length === 0 || dayAt >= span || (per > 2 && x % per === per - 1)) {
      heights.push(0);
      marked.push(false);
      continue;
    }
    while (k + 1 < days.length && days[k + 1].day <= dayAt) k += 1;
    heights.push(Math.max(1, Math.round((days[k].ants / top) * CHART_H)));
    marked.push(markDay >= 0 && (per > 1 ? dayAt === markDay : Math.floor((markDay * CHART_W) / span) === x));
  }
  return { heights, marked };
}

let chartCache: { last: DayRecord | undefined; mark: number; element: Element } | null = null;

/**
 * The colony's ants day by day, as a small picture, with `markDay` (or -1) drawn white. Made again only when it
 * changes: it takes a while on the BUSY Bar. (A separate marker drawn over it did not show on the back display.)
 */
function chart(days: readonly DayRecord[], markDay: number): Element {
  // Keyed on the newest record itself: a new day or another colony makes a new one.
  const last = days[days.length - 1];
  if (chartCache !== null && chartCache.last === last && chartCache.mark === markDay) return chartCache.element;
  const { heights, marked } = chartColumns(days, markDay);
  const rows: string[] = [];
  for (let y = 0; y < CHART_H; y += 1) {
    const cells: string[] = [];
    const level = CHART_H - 1 - y;
    for (let x = 0; x < CHART_W; x += 1) cells.push(level < heights[x] ? (marked[x] ? "m" : "b") : y === CHART_H - 1 ? "l" : ".");
    rows.push(cells.join(""));
  }
  const data = ["! XPM2", `${CHART_W} ${CHART_H} 4 1`, ". c none", "b c #8C8C8C", "m c #FFFFFF", "l c #505050", ...rows].join("\n");
  const element: Element = { id: "b_chart", type: "xpmbitmap", display: "back", data, x: 4, y: CHART_Y, align: "top_left" };
  chartCache = { last, mark: markDay, element };
  return element;
}

export type BackView = (
  | {
      readonly mode: "colony";
      readonly day: number;
      readonly ants: number;
      readonly young: number;
      readonly cells: number;
      readonly chambers: number;
      readonly days: readonly DayRecord[];
      readonly note: string;
      /** Which screen is in view ("Screen 2 of 4, top level"), and the map of the ground with it lit (XPM2). */
      readonly place: string;
      readonly map: string;
    }
  | { readonly mode: "follow"; readonly day: number; readonly who: string; readonly doing: string; readonly age: string; readonly days: readonly DayRecord[] }
  /** `index` is the record shown, of the colony's day records; `of` is today. */
  | { readonly mode: "lapse"; readonly index: number; readonly record: DayRecord; readonly of: number; readonly days: readonly DayRecord[] }
  /** The "New colony?" card is showing. */
  | { readonly mode: "ask"; readonly day: number; readonly days: readonly DayRecord[] }
) & {
  /** The help at the foot. */
  readonly help: Help;
};

/**
 * The help at the foot of the back display, in the shared format of every app: presses, the turn, holds, Back last, on
 * three lines. A held Back leaves, but that is the bar's own way out, so it is not named. Widths measured in `small` at build time
 * (tests/back.test.ts): every line ends at least 4 px short of the status bar (140 px from x 4). TURN names the wheel's
 * job now, and OK the job it switches to; the Start/Pause hold is REPLAY here (TIME-LAPSE did not fit). A new colony
 * is started from the settings, not a control, so no line names it.
 */
export type Help = readonly string[];

export type HelpFor = "live" | "lapse" | "tips" | "ask" | "catching";

export function helpOf(kind: HelpFor, job: WheelJob, following = false): Help {
  if (kind === "tips") return ["START: NEXT   OK: NEXT   TURN: NEXT", "BACK: END TIPS"];
  if (kind === "ask") return ["START: YES", "BACK: NO"];
  // While the colony catches up, the controls wait for it (no day is skipped); the bar's own held Back still leaves.
  if (kind === "catching") return ["HOLD BACK: LEAVE"];
  if (kind === "lapse") return ["START: STOP   OK: STOP   TURN: STOP", "BACK: STOP"];
  // Following, the wheel goes from ant to ant and Back stops it; otherwise the wheel scrolls one way and OK switches it.
  const turn = following ? "ANTS" : jobName(job);
  return [`START: FOOD   OK: ${jobName(nextJob(job))}`, `TURN: ${turn}   HOLD START: REPLAY`, `BACK: ${following ? "STOP" : "FOLLOW"}`];
}

let mapCache: { data: string; element: Element } | null = null;

/** The map of the ground (map.ts) as an element, made again only when it changes. */
function mapOf(data: string): Element {
  if (mapCache !== null && mapCache.data === data) return mapCache.element;
  mapCache = { data, element: { id: "b_map", type: "xpmbitmap", display: "back", data, x: 4, y: CHART_Y, align: "top_left" } };
  return mapCache.element;
}

export function backOf(view: BackView): Element[] {
  const shownDay = view.mode === "lapse" ? view.record.day : view.day;
  const elements: Element[] = [back("b_title", "ANT COLONY", "small", DIM, 4, TITLE_Y), back("b_day", `Day ${shownDay + 1}`, "small", SOFT, 146, TITLE_Y, "top_right")];
  if (view.mode === "colony") {
    elements.push(back("b_big", `${view.ants} ants`, "bold", WHITE, 4, BIG_Y));
    elements.push(back("b_l1", view.note !== "" ? view.note : `${view.young} eggs and young`, "small", SOFT, 4, LINE_Y[0]));
    elements.push(back("b_l2", `Nest ${view.cells} cells, ${view.chambers} ${view.chambers === 1 ? "chamber" : "chambers"}`, "small", SOFT, 4, LINE_Y[1]));
    elements.push(back("b_l3", view.place, "small", DIM, 4, LINE_Y[2]));
    elements.push(mapOf(view.map));
  } else if (view.mode === "follow") {
    elements.push(back("b_big", view.who, "bold", WHITE, 4, BIG_Y));
    const lines = wrap(view.doing, 27);
    elements.push(back("b_l1", lines[0] ?? "", "small", SOFT, 4, LINE_Y[0]));
    elements.push(back("b_l2", lines.slice(1).join(" "), "small", SOFT, 4, LINE_Y[1]));
    elements.push(back("b_l3", view.age, "small", DIM, 4, LINE_Y[2]));
  } else if (view.mode === "ask") {
    elements.push(back("b_big", "New colony?", "bold", WHITE, 4, BIG_Y));
    elements.push(back("b_l1", "A new colony starts on day 1.", "small", SOFT, 4, LINE_Y[0]));
    elements.push(back("b_l2", "This one is not kept.", "small", SOFT, 4, LINE_Y[1]));
    elements.push(back("b_l3", `Ants, day 1 to ${view.day + 1}`, "small", DIM, 4, LINE_Y[2]));
    elements.push(chart(view.days, -1));
  } else {
    elements.push(back("b_big", "Time-lapse", "bold", WHITE, 4, BIG_Y));
    elements.push(back("b_l1", `Day ${view.record.day + 1} of ${view.of + 1}`, "small", SOFT, 4, LINE_Y[0]));
    elements.push(back("b_l2", `${view.record.ants} ants, nest ${view.record.size} cells`, "small", SOFT, 4, LINE_Y[1]));
    elements.push(back("b_l3", `Ants, day 1 to ${view.of + 1}`, "small", DIM, 4, LINE_Y[2]));
    elements.push(chart(view.days, view.record.day));
  }
  view.help.forEach((line, i) => elements.push(back(`b_help${i}`, line, "small", DIM, 4, CONTROL_Y[i])));
  return elements;
}

/** What the app is doing, as far as the back display needs to know. */
export interface Situation {
  /** The time-lapse's record, while it plays. */
  readonly lapseIndex: number | null;
  /** The day the time-lapse shows (its record is the nearest before it). */
  readonly lapseDay?: number;
  /** While the colony catches up: whether "Skip ahead" asked for it, and the day (from 0) it runs to. */
  readonly catchingUp: { readonly ahead: boolean; readonly to: number } | null;
  /** 0 for the queen, else an ant's id; -1 for nobody. */
  readonly followed: number;
  readonly ant: Ant | undefined;
  /** A line to show for a moment ("Food dropped on the grass"); empty for none. */
  readonly note: string;
  /** Whether the "New colony?" card is showing, and whether the first launch's tips are. */
  readonly asking: boolean;
  readonly tips: boolean;
  /** Which way the wheel scrolls, and whether Back turned following on; which screen is in view, for the back display;
   * the map with it lit. */
  readonly job: WheelJob;
  readonly following: boolean;
  readonly place: string;
  readonly map: string;
}

const days = (n: number): string => (n === 1 ? "1 day" : `${n} days`);

/** What the back display says about the colony now. */
export function storyOf(colony: Colony, s: Situation): BackView {
  const today = day(colony);
  const help = helpOf(s.asking ? "ask" : s.tips ? "tips" : s.catchingUp !== null ? "catching" : s.lapseIndex !== null ? "lapse" : "live", s.job, s.following);
  if (s.asking) return { mode: "ask", day: today, days: colony.days, help };
  if (s.lapseIndex !== null) {
    const record = colony.days[s.lapseIndex];
    return { mode: "lapse", index: s.lapseIndex, record: { ...record, day: s.lapseDay ?? record.day }, of: today, days: colony.days, help };
  }
  if (s.followed === 0) {
    const doing = colony.eggs >= 1 ? "Laying eggs, with her workers round her" : "Resting in her chamber";
    return { mode: "follow", day: today, who: "The queen", doing, age: `${days(today + 1)} old, as old as the colony`, days: colony.days, help };
  }
  if (s.ant !== undefined) return { mode: "follow", day: today, who: `Worker ${s.ant.id}`, doing: s.ant.doing, age: `${days(s.ant.age)} old`, days: colony.days, help };
  const note = s.catchingUp !== null ? `${s.catchingUp.ahead ? "Skipping ahead" : "Catching up"}: day ${today + 1} of ${s.catchingUp.to + 1}` : s.note;
  return { mode: "colony", day: today, ants: Math.floor(colony.workers), young: Math.floor(young(colony)), cells: colony.cells, chambers: colony.nest.rooms.length, days: colony.days, note, place: s.place, map: s.map, help };
}

/**
 * The note after a catch-up: how much of the colony's time went by (in its own days, at the pace) and what was dug
 * meanwhile, so opening the app says what changed (the time-lapse shows it, on a held Start/Pause).
 */
export function awayNote(ahead: boolean, minutes: number, dug: number): string {
  const hours = Math.round(minutes / 60);
  const span = minutes >= DAY_MIN ? days(Math.round(minutes / DAY_MIN)) : hours === 1 ? "1 hour" : `${hours} hours`;
  const head = ahead ? `Skipped ${span}` : `${span[0].toUpperCase()}${span.slice(1)} went by`;
  return dug > 0 ? `${head}: ${dug === 1 ? "1 cell" : `${dug} cells`} dug` : head;
}

/** A short key for a back view, from its few fields: the display is made again only when it changes. */
export function keyOf(view: BackView): string {
  const newest = view.days[view.days.length - 1];
  const head = `${view.mode}|${view.help.join("/")}|${view.days.length}|${newest?.day}|${newest?.ants}`;
  if (view.mode === "lapse") return `${head}|${view.index}|${view.record.day}|${view.of}`;
  if (view.mode === "follow") return `${head}|${view.day}|${view.who}|${view.doing}|${view.age}`;
  if (view.mode === "ask") return `${head}|${view.day}`;
  // The place names the screen; the map's own text changes with the nest (comparing it is quick).
  return `${head}|${view.day}|${view.ants}|${view.young}|${view.cells}|${view.chambers}|${view.note}|${view.place}|${view.map}`;
}
