// Ant Colony: a cut through the ground where an ant colony lives and grows over days and weeks. Its ground is four
// screens wide and two levels deep, with a hill above each screen; the front display shows one screen at a time
// (view.ts).
//
//   Start        drop food on the grass: an ant finds it, others come and carry it in
//   Start held   a time-lapse of the colony's whole life, moving to where it grew (any control stops it)
//   Wheel        scroll across the screens, or up and down (hill, top, deep); following, the next ant
//   OK           switch the wheel between across and up and down (held, the same: a new colony is started from
//                the "New colony" setting, which asks on a card first)
//   Back         follow an ant (in a spotlight, its story on the back display), or stop following
//   Back held    leave (the bar's own way out). The colony lives on and has grown when the app is opened again
//
// A slow press counts as a press (input.ts). The first launch's tips go one card a press; Back puts them away (hints.ts).
// At either end the picture nudges a pixel and back. Opening the app runs the time it was closed first, behind one card
// when it is long (no show of the days; the controls wait for it), then shows the colony as it is today.
//
// Now and then a visitor passes (visitors.ts): a beetle, a rain shower, a leaf, a butterfly. With "Sounds" on, food
// the person dropped lands with a soft patter, and the ends of the ground have a soft low note (sound.ts).
//
// This file only wires the parts together: the colony (colony.ts) and its ants (ants.ts), the player of its days
// (playback.ts), the visitors, what each control does, and when to draw (front.ts, back.ts, through screen.ts).
import { device } from "@shared/device";
import manifest from "./appmeta/manifest.json";
import { type Ant, BITES, antLayer, dropCrumb, followable, foodSpot, landLeaf, newCrowd, populate, takeCover, update } from "./ants.ts";
import { createAsk } from "./ask.ts";
import { awayNote, storyOf } from "./back.ts";
import { type Colony, DAY_MIN, HEAD_START_DAYS, REACHED_CELLS, advance, day, floorsByScreen, fullyGrown, newColony, owed } from "./colony.ts";
import { type Config, DEFAULTS, watchConfig } from "./config.ts";
import { createDisplay } from "./display.ts";
import { NOBODY, QUEEN, type Target, type WheelJob, antScreens, jobName, nextJob, nextTourStop, stepInOrder, stepPlace } from "./follow.ts";
import { type SkyTime, skyTime } from "./front.ts";
import { hillAnts, hillAntsKey, hillPicture, hillsOf } from "./hill.ts";
import { createHints } from "./hints.ts";
import { createDecoder } from "./input.ts";
import { locatorPicture, mapPicture, viewDug } from "./map.ts";
import { createMessages } from "./messages.ts";
import { LEVELS, SCREENS, VIEW_W, at } from "./nest.ts";
import { LOOKS, picture, pictureKey, queenSpot } from "./picture.ts";
import { CARD_FROM_MIN, createPlayer } from "./playback.ts";
import { randomOf } from "./random.ts";
import { createScreen } from "./screen.ts";
import { createSound } from "./sound.ts";
import { hintSeen, loadColony, loadSkipped, loadView, markHintSeen, markNewColonyAsked, newColonyAsked, saveColony, saveFed, saveSkipped, saveView } from "./store.ts";
import { createTimer } from "./timer.ts";
import { type Scene, type Visitor, type VisitorKind, newVisitor, noteOf, sceneOf, waitFor } from "./visitors.ts";
import { HIGHEST, HOME_VIEW, placeOf, viewOf, type View, across, deep, hill, left, local, onTop, setView, shows, view, viewName } from "./view.ts";
import { grassRow, groundOf } from "./walk.ts";

const APP = manifest.id;

/** How often the ants are looked at (each takes a step every 200-290 ms). */
const TICK_MS = 100;
/** How often the colony itself runs on: digging, eggs, food. */
const COLONY_MS = 20000;
/** The colony is saved at most this often while the app runs, and when it is left, and when its day turns. */
const SAVE_EVERY_MS = 30 * 60000;
/** Ants on the grass this many columns from a beetle hurry home. */
const BEETLE_REACH = 10;
/** The back display's map of the ground follows the digging at most this often. */
const MAP_MS = 20000;
/** Leaving within this long of the last save, with no food dropped since, does not write the colony again. */
const LEAVE_SAVE_MS = 10 * 60000;
/** How long the nest stays a pixel aside when the wheel meets an end of the ground. */
const NUDGE_MS = 180;
/** How long after a screen scrolled to is drawn its ants come: long enough for the picture to go out first. */
const ANTS_AFTER_MS = 60;
/** Small things kept at once when they change (food dropped, the screen in view), then at most this often. */
/** How long the "New colony" card has to reach the bar before the colony's first days are worked out. */
const FOUND_AFTER_MS = 80;
/**
 * The catch-up's card shows only once it has taken this long (a short one opens a moment later, with nothing flashed
 * up), and its count moves on at most every PROGRESS_MS: each frame takes the bar's time from the days it runs.
 */
const CARD_AFTER_MS = 700;
const PROGRESS_MS = 700;
/** How long the back display says what went by while the app was closed. */
const AWAY_NOTE_MS = 12000;
const KEEP_EVERY_MS = 2000;

function main(): void {
  const report = (err: unknown): void => console.error(`${APP}: ${err instanceof Error ? err.message : String(err)}`);
  const screen = createScreen(APP, device, report);
  const display = createDisplay(screen);
  const rand = randomOf({ state: Date.now() & 0x7fffffff });
  const tickTimer = createTimer();
  const colonyTimer = createTimer();

  let config: Config = DEFAULTS;
  let stopped = false;
  let colony: Colony | null = null;
  const crowd = newCrowd();
  let followed = NOBODY;
  /** What the wheel does: follow ants, move along the screens, or move up and down the levels. OK switches it. */
  let job: WheelJob = "across";
  /** Back turned following on: the wheel goes from ant to ant. */
  let following = false;
  /** Where the hill's ants were last drawn (hill.ts): the hill's picture of them is made again only when they move. */
  let hillKey = "";
  /** The ants job's order through the screen's ants (follow.ts, stepInOrder): made again on each screen. */
  let antOrder: number[] = [];
  let nestChanged = false;
  /** The launch's replay of a grown colony is still to come (see replay()). */
  let replayDue = true;
  let lastSave = 0;
  /** Food was dropped (or a leaf landed) since the colony was last saved: leaving saves it, however recent. */
  let fedSinceSave = false;
  /** The nest and ants sit a pixel aside (-1 or 1) for a moment when the wheel meets an end of the ground. */
  let nudge = 0;
  const nudgeTimer = createTimer();
  /** The ants of a screen scrolled to come a moment after its picture (moveTo). */
  const antsTimer = createTimer();
  /** Bites dropped since the colony was saved, and when the small things were last kept. */
  let fedBites = 0;
  let lastKeep = 0;
  const keepTimer = createTimer();
  /** "Tour the nest": the next move to a busy screen, and whether the view is moving for it (it is not saved then). */
  const tourTimer = createTimer();
  let touring = false;
  /** A new colony is being founded: its card shows meanwhile (restart). */
  const foundTimer = createTimer();
  let starting = false;
  /** When the catch-up began, and when its card's count last moved on. */
  let catchStart = 0;
  let lastProgress = 0;
  let savedDay = -1;
  /** What the nest's picture was last made from: the colony's tick makes it again only when that changed. */
  let shownKey = "";
  let sky: SkyTime | null = null;
  /** The visitor passing now and what it shows, when the next may come, and the kind that came last. */
  let visitor: Visitor | null = null;
  let scene: Scene | null = null;
  let nextVisit = Number.POSITIVE_INFINITY;
  let lastKind: VisitorKind | null = null;

  const look = () => LOOKS[config.look];
  const followedAnt = () => (followed > QUEEN ? crowd.ants.find((a) => a.id === followed) : undefined);

  /**
   * The map of the ground for the back display: made again when the screen in view changes, and for a changed nest
   * at most every MAP_MS (it takes a while on the BUSY Bar, and while days are playing the back display shows the
   * day instead).
   */
  let map = { screen: -1, level: -9, cells: -1, at: 0, data: "", place: "" };
  const mapNow = (c: Colony): { data: string; place: string } => {
    // While the time-lapse plays, the back display shows its chart instead: the map waits until it ends.
    if (player.lapse !== null) return map;
    const v = view();
    const now = Date.now();
    const moved = v.screen !== map.screen || v.level !== map.level;
    const grew = c.cells !== map.cells && now - map.at >= MAP_MS && player.catching === null && player.lapse === null;
    if (moved || grew) {
      const name = viewName(v);
      const place = v.level < 0 ? (hillsOf(c, v.screen).length > 0 ? name : `${name}: no hill yet`) : viewDug(c, v) ? name : `${name.replace(" level", "")}: not dug yet`;
      map = { screen: v.screen, level: v.level, cells: c.cells, at: now, data: mapPicture(c, v), place };
    }
    return map;
  };

  /** Where on the screen the ant (or the queen) followed is, for the spotlight; null when nobody is. */
  const spotNow = (c: Colony): { x: number; y: number } | null => {
    let cell = -1;
    if (followed === QUEEN) {
      const queen = queenSpot(c);
      if (queen !== null) cell = at(queen.x + 2, queen.y);
    } else {
      const ant = followedAnt();
      if (ant !== undefined && ant.trail.length > 0) cell = ant.trail[0];
    }
    const k = local(cell);
    return k < 0 ? null : { x: k % VIEW_W, y: Math.floor(k / VIEW_W) };
  };

  const draw = (): void => {
    const catching = player.catching;
    if (stopped || colony === null || (!display.ready && catching === null)) return;
    const lapse = player.lapse;
    const shownDay = lapse !== null ? lapse.day : null;
    const rain = scene?.raining === true ? (visitor?.night === true ? "night" : "day") : null;
    const behind = catching === null ? null : { ahead: catching.ahead, day: day(colony), to: catching.to };
    const moment = { playing: shownDay !== null || catching !== null, light: config.light, day: shownDay, toast: messages.toast, locator: messages.locator ? locatorPicture(colony, view(), shownDay !== null) : null, hintCard: hints.card, asking: ask.open, starting, catching: behind, clouds: hill() || deep() ? 0 : (scene?.clouds ?? 0), rain: hill() || deep() ? null : rain, hill: hill(), nudge, spot: spotNow(colony) } as const;
    const note = messages.note !== "" || visitor === null ? messages.note : noteOf(visitor);
    const here = mapNow(colony);
    display.show(moment, storyOf(colony, { lapseIndex: lapse?.index ?? null, lapseDay: lapse?.day, catchingUp: player.catching, followed, ant: followedAnt(), note, asking: ask.open, tips: hints.card !== null, job, following, place: here.place, map: here.data }));
  };

  /** The sky for the hour (or the setting), made again only when it changes. */
  const drawSky = (): void => {
    const time = skyTime(new Date().getHours(), config.sky);
    if (time === sky) return;
    display.sky((sky = time));
    // The hill's picture paints the sky above the strip in the same time of day.
    if (hill()) drawNest();
  };

  const drawNest = (): void => {
    if (colony === null) return;
    const lapse = player.lapse;
    const shownDay = lapse !== null ? lapse.day : undefined;
    // Above ground: the hills, as they were on the day the time-lapse shows.
    if (hill()) display.nest(hillPicture(colony, look(), sky ?? "day", view().screen, shownDay, shownDay === undefined ? crowd.crumbs : []));
    else display.nest(shownDay !== undefined ? picture(colony, look(), { day: shownDay }) : picture(colony, look(), { crumbs: crowd.crumbs, sleepersShift: crowd.sleepersShift, queenGold: followed === QUEEN }));
    crowd.pictureStale = false;
  };

  // A visitor is on the grass: off the top level only the back display tells of it. Above ground, the hill's ants.
  const drawAnts = (): void => display.ants(hill() && colony !== null ? hillAnts(colony, look(), view().screen, Date.now()) : antLayer(crowd, look(), followed, onTop() ? scene : null));

  const messages = createMessages(draw);
  const sound = createSound(APP, () => config.sound, report);
  // The tips ended (the last card shown, or Back): a grown colony's replay may follow.
  const hints = createHints(hintSeen, () => {
    markHintSeen(report);
    replay();
  }, draw);
  const ask = createAsk(() => restart(), draw);
  const player = createPlayer({
    colony: () => colony,
    pace: () => config.pace,
    redraw: () => {
      drawNest();
      draw();
    },
    progress: () => {
      const now = Date.now();
      if (now - catchStart < CARD_AFTER_MS || now - lastProgress < PROGRESS_MS) return;
      lastProgress = now;
      draw();
    },
    // Today, live, with a word on the back display of what went by meanwhile. Not saved behind the card (a big colony
    // takes the bar a second to save): the colony's first run saves it, its day having changed, and so does leaving.
    caughtUp: (done) => {
      if (colony === null) return;
      nestChanged = true;
      lastProgress = 0;
      goLive();
      messages.showNote(awayNote(done.ahead, done.minutes, colony.cells - done.cells), AWAY_NOTE_MS);
    },
    // The time-lapse goes to the screen where the colony grew most at each moment.
    moveTo: (place) => {
      if (colony !== null) moveTo(colony, viewOf(place));
    },
    here: () => (hill() ? -1 : placeOf(view())),
    // The screen the time-lapse ended on is kept, and its ants come at once (none were made while the days played).
    lapseEnded: () => {
      keep();
      if (colony !== null && !hill()) populate(colony, crowd, Date.now(), rand);
      drawAnts();
    },
    drawing: () => display.behind,
  });

  const save = (force: boolean): void => {
    if (colony === null) return;
    const now = Date.now();
    if (!force && now - lastSave < SAVE_EVERY_MS && day(colony) === savedDay) return;
    saveColony(colony, crowd.crumbs.reduce((n, c) => n + c.bites, 0), report);
    saveView(view(), report);
    lastSave = now;
    savedDay = day(colony);
    fedSinceSave = false;
    fedBites = 0;
  };

  /**
   * Keeps the small things at once, then at most every KEEP_EVERY_MS while they keep changing: the food dropped since
   * the colony was saved, and the screen in view. An app stopped from outside (another app started) gets no word to
   * save first; writing the whole colony would take the bar a second or two each time.
   */
  const keepNow = (): void => {
    lastKeep = Date.now();
    if (fedBites > 0) saveFed(fedBites, report);
    saveView(view(), report);
  };
  const keep = (): void => {
    if (stopped) return;
    const wait = lastKeep + KEEP_EVERY_MS - Date.now();
    if (wait <= 0) return keepNow();
    if (!keepTimer.pending) keepTimer.start(wait, keepNow);
  };
  const keepFed = (bites: number): void => {
    fedBites += bites;
    keep();
  };

  /**
   * Leaving saves the colony unless it was saved a few minutes ago and nothing was fed since: writing a big colony
   * takes the BUSY Bar a couple of seconds, and the next launch's catch-up covers the minutes in between all the same.
   */
  const saveOnLeave = (): void => {
    if (colony === null) return;
    const recent = lastSave > 0 && Date.now() - lastSave < LEAVE_SAVE_MS && player.catching === null;
    if (recent && !fedSinceSave) saveView(view(), report);
    else save(true);
  };

  // ------------------------------------------------------------ the visitors

  const endVisit = (now: number): void => {
    visitor = null;
    scene = null;
    crowd.inside = false;
    nextVisit = now + waitFor(rand, config.pace > 1);
  };

  /**
   * Brings a visitor when one is due (not over a card), moves it on, and lets the ants react: they keep inside while
   * it rains or a beetle is about, and a leaf that lands is food. True when the visitor's picture changed.
   */
  const visit = (c: Colony, now: number): boolean => {
    // A visitor crosses the screen in view, in the screen's own columns (visitors.ts); the ants' are the ground's.
    const x0 = left();
    if (visitor === null) {
      if (now < nextVisit || hints.card !== null || ask.open) return false;
      const spot = foodSpot(c, crowd, rand);
      visitor = newVisitor(rand, now, lastKind, skyTime(new Date().getHours(), config.sky), spot < 0 ? -1 : spot - x0);
      lastKind = visitor.kind;
    }
    const g = groundOf(c);
    const before = scene?.key ?? "";
    const next = sceneOf(visitor, now, (x) => grassRow(g, x0 + x));
    scene = next;
    // Only the ants on the top level keep inside: the deep level is out of the weather.
    crowd.inside = next.inside && onTop();
    if (next.inside) {
      const near = next.x === null ? () => true : (x: number) => Math.abs(x - (x0 + (next.x ?? x - x0))) <= BEETLE_REACH;
      takeCover(c, crowd, now, near, visitor.kind === "rain" ? "Hurrying inside out of the rain" : "Hurrying away from a beetle");
    }
    if (next.landed && onTop() && visitor.landX >= 0 && landLeaf(c, crowd, x0 + visitor.landX)) {
      fedSinceSave = true;
      messages.showNote("A leaf landed: food for the ants");
    }
    if (next.over) endVisit(now);
    return onTop() && (scene?.key ?? "") !== before;
  };

  // ------------------------------------------------------------ the live colony

  const tick = (): void => {
    if (stopped || colony === null) return;
    tickTimer.start(TICK_MS, tick);
    if (player.lapse !== null || player.catching !== null) return;
    const now = Date.now();
    // Above ground there are only the hill's ants, worked out from the time; the visitors keep to the top level.
    if (hill()) {
      const key = hillAntsKey(colony, view().screen, now);
      if (key === hillKey) return;
      hillKey = key;
      drawAnts();
      return draw();
    }
    const visiting = visit(colony, now);
    const moved = update(colony, crowd, now, rand, nestChanged) || visiting;
    nestChanged = false;
    if (crowd.landed > 0) {
      crowd.landed = 0;
      sound.patter();
    }
    if (followed > QUEEN) {
      const out = crowd.exited.find((e) => e.ant.id === followed);
      if (out !== undefined) return carryOver(colony, out.ant, out.cell);
      if (followedAnt() === undefined) {
        followed = NOBODY;
        messages.showNote("The ant you followed went to bed");
      }
    }
    const stale = crowd.pictureStale;
    if (stale) drawNest();
    if (moved) drawAnts();
    if (moved || stale) draw();
  };

  const colonyTick = (): void => {
    if (stopped || colony === null) return;
    colonyTimer.start(COLONY_MS, colonyTick);
    if (player.catching !== null) return;
    const minutes = owed(colony, Date.now(), config.pace);
    // A long gap (the bar's clock set forward, or the bar asleep) runs behind the card, as on opening.
    if (minutes > CARD_FROM_MIN) return catchUp(minutes);
    if (advance(colony, minutes, config.pace).nest) nestChanged = true;
    drawSky();
    const key = pictureKey(colony);
    if (player.lapse === null && key !== shownKey) {
      shownKey = key;
      drawNest();
    }
    // Not while the time-lapse plays: saving a big colony takes the bar over a second, a stall in the middle of it.
    if (player.lapse === null) save(false);
    draw();
  };

  /** Runs the colony through `minutes` of its time behind the card, then goes live on today (caughtUp). */
  const catchUp = (minutes: number, ahead = false): void => {
    stopFollowing();
    antsTimer.cancel();
    catchStart = Date.now();
    player.catchUp(minutes, ahead);
  };

  /**
   * "Skip ahead" (a play-test asked for a way to advance days): when the setting differs from the number last carried
   * out, the colony minutes of that many days, to run on top of any time away (the limit on the time away does not
   * take them), behind the card as on opening; else 0. Nothing happens while the settings are unread.
   */
  const skipAhead = (): number => {
    if (config.skip === null || config.skip === loadSkipped()) return 0;
    saveSkipped(config.skip, report);
    return config.skip * DAY_MIN;
  };

  // ------------------------------------------------------------ moving along the ground

  /**
   * Shows another screen: its ants on the move instead of the last screen's (food left on the grass of a screen left
   * behind is carried in while nobody watches), a few words in the corner saying where this is, and its picture.
   * `arriving` is an ant that walks in with the view.
   */
  const moveTo = (c: Colony, next: View, arriving: Ant | null = null, antsNow = false): void => {
    const now = Date.now();
    if (next.screen !== view().screen) {
      c.dropped += crowd.crumbs.reduce((n, k) => n + k.bites, 0);
      crowd.crumbs.length = 0;
    }
    crowd.ants.length = 0;
    antOrder = [];
    // The ant followed stays followed only if it walks in with the view (the queen only if she is on this screen).
    if (arriving === null && followed > QUEEN) followed = NOBODY;
    setView(next);
    // No ants while days are playing (they would walk through the past). Scrolling, the new screen is drawn first and
    // its ants come a moment later, so the screen changes sooner; following, they are needed at once.
    const playing = player.lapse !== null || player.catching !== null;
    antsTimer.cancel();
    if (!hill() && !playing) {
      if (antsNow || arriving !== null) populate(c, crowd, now, rand);
      else {
        antsTimer.start(ANTS_AFTER_MS, () => {
          if (stopped || colony !== c || hill() || player.lapse !== null || player.catching !== null) return;
          populate(c, crowd, Date.now(), rand);
          drawAnts();
          draw();
        });
      }
    }
    if (arriving !== null) crowd.ants.push(arriving);
    if (followed === QUEEN && targets(c).every((t) => t.id !== QUEEN)) followed = NOBODY;
    nestChanged = true;
    // The time-lapse moves the view by itself: the screen is kept once it stops, not at every move (each write
    // rewrites flash).
    if (player.lapse === null && !touring) keep();
    // The locator in the corner shows where the view is now (the time-lapse's day is in the other corner), drawn with
    // the rest below. While days play, no ants show, so their picture is not made.
    messages.showLocator(false);
    drawNest();
    if (!playing) drawAnts();
    draw();
  };

  /** The ants and the queen that can be followed on this screen. */
  const targets = (c: Colony): Target[] => {
    const list: Target[] = followable(crowd, followed);
    const queen = queenSpot(c);
    if (queen !== null && shows(queen.x + 2, queen.y)) list.push({ id: QUEEN, x: queen.x + 2 });
    return list;
  };

  /**
   * The ant followed went over the screen's edge: the view goes with it, to the screen beside or the level below
   * (or above), and it walks on from just across the edge.
   */
  const carryOver = (c: Colony, ant: Ant, cell: number): void => {
    const way = across(cell, (i) => c.nest.walk.has(i));
    if (way === null) {
      followed = NOBODY;
      return;
    }
    const walker: Ant = { ...ant, trail: [way.entry, way.entry, way.entry], path: [], rethink: true, gone: false, leaving: false, wiggle: 0, next: Date.now() + ant.pace };
    moveTo(c, way.view, walker);
  };

  /**
   * The wheel at an end (of the ants on the screen, the screens, the levels): the nest and ants nudge a pixel the way
   * the wheel turned and back, with the soft end note (with "Sounds" on), and the corner says where this is. The nudge
   * shows with sounds off.
   */
  const atEnd = (delta: number): void => {
    nudge = delta > 0 ? 1 : -1;
    sound.edge();
    messages.showLocator();
    nudgeTimer.start(NUDGE_MS, () => {
      nudge = 0;
      draw();
    });
  };

  /**
   * Following (Back turned it on): the next ant on this screen; past the last one, the view moves to the next screen
   * with ants along ANT_ROUTE and follows its first (counter-clockwise, its last).
   */
  const nextAnt = (c: Colony, delta: number): void => {
    const v = view();
    const wasQueen = followed === QUEEN;
    const stop = hill() ? { order: [], followed: NOBODY, end: true } : stepInOrder(antOrder, targets(c), followed, delta);
    antOrder = stop.order;
    if (stop.end) {
      for (const [screen, level] of antScreens(v.screen, v.level, delta)) {
        if (!viewDug(c, { screen, level })) continue;
        moveTo(c, { screen, level }, null, true);
        const arrived = stepInOrder([], targets(c), NOBODY, 1).order;
        if (arrived.length === 0) continue;
        antOrder = arrived;
        followed = delta > 0 ? arrived[0] : arrived[arrived.length - 1];
        if (followed === QUEEN) drawNest();
        drawAnts();
        return draw();
      }
      return atEnd(delta);
    }
    followed = stop.followed;
    if (wasQueen || followed === QUEEN) drawNest();
    drawAnts();
    draw();
  };

  /** The wheel: following, the next ant; otherwise it scrolls across (the screens) or up and down (the levels). */
  const turn = (c: Colony, delta: number): void => {
    if (following) return nextAnt(c, delta);
    const v = view();
    if (job === "across") {
      const screen = stepPlace(v.screen, delta, 0, SCREENS - 1);
      return screen === null ? atEnd(delta) : moveTo(c, { screen, level: v.level });
    }
    const level = stepPlace(v.level, delta, HIGHEST, LEVELS - 1);
    return level === null ? atEnd(delta) : moveTo(c, { screen: v.screen, level });
  };

  /** Following ends: nobody in the spotlight, the wheel scrolls again (the queen drawn plain if she was followed). */
  const stopFollowing = (): void => {
    const wasQueen = followed === QUEEN;
    following = false;
    followed = NOBODY;
    antOrder = [];
    if (wasQueen && colony !== null) drawNest();
  };

  /** Back: follow an ant (the first on the screen, or on the next screen with ants), or stop following. */
  const toggleFollow = (c: Colony): void => {
    if (following) {
      stopFollowing();
      messages.showToast(`TURN: ${jobName(job)}`);
      drawAnts();
      return draw();
    }
    following = true;
    messages.showToast("TURN: ANTS");
    nextAnt(c, 1);
  };

  /** OK: the wheel scrolls the other way, named at the top ("TURN: UP-DOWN"); following stops. */
  const switchJob = (): void => {
    job = nextJob(job);
    if (following) {
      stopFollowing();
      drawAnts();
    }
    messages.showToast(`TURN: ${jobName(job)}`);
    draw();
  };

  /**
   * "Replay on open": once a launch, after any tips, a colony spread over all eight soil screens plays its whole life
   * back on the screen in view. Any control stops it as the time-lapse does.
   */
  const replay = (): void => {
    if (!replayDue) return;
    replayDue = false;
    if (colony === null || !config.replay || player.lapse !== null || player.catching !== null || ask.open || !fullyGrown(colony)) return;
    stopFollowing();
    player.playLapse();
  };

  /**
   * "Tour the nest" (asked for in a play-test): every so often the view moves on by itself to the next screen where
   * the nest has spread, along the ants' route. A control starts the wait again; while an ant is followed, the days
   * play, a tip or the card shows, it waits. Tour moves are not saved (each write rewrites flash).
   */
  const scheduleTour = (): void => {
    tourTimer.cancel();
    if (!stopped && config.tour > 0) tourTimer.start(config.tour, tourStep);
  };
  const tourStep = (): void => {
    const c = colony;
    if (stopped || c === null) return;
    if (following || player.lapse !== null || player.catching !== null || hints.card !== null || ask.open) return scheduleTour();
    const v = view();
    const next = nextTourStop(floorsByScreen(c.nest), v.screen, v.level, REACHED_CELLS);
    if (next !== null) {
      touring = true;
      moveTo(c, { screen: next[0], level: next[1] });
      touring = false;
    }
    scheduleTour();
  };

  /** Starts the live colony: its ants on the move, and the hints on a first launch. */
  const goLive = (): void => {
    if (colony === null) return;
    if (!hill()) populate(colony, crowd, Date.now(), rand);
    shownKey = pictureKey(colony);
    drawNest();
    drawAnts();
    hints.begin(config.tipsAlways);
    if (hints.card === null) replay();
    endVisit(Date.now());
    tickTimer.start(TICK_MS, tick);
    colonyTimer.start(COLONY_MS, colonyTick);
    scheduleTour();
    checkNewColony();
    draw();
  };

  /** A new colony, with its head start of a few days' digging done (its counter still starts at Day 1). */
  const found = (): Colony => newColony(Math.floor(rand() * 0x7fffffff), Date.now(), HEAD_START_DAYS);

  /**
   * Opens the saved colony (or founds one) on today: the time the app was closed is run first, behind a card when it is
   * long (a play-test asked to open straight on the colony as it is now, like checking in on a real one).
   */
  const open = (): void => {
    drawSky();
    const saved = loadColony();
    const c = saved ?? found();
    colony = c;
    const fresh = saved === null;
    // On the screen it was left on; a new colony on its home screen.
    setView((fresh ? null : loadView()) ?? HOME_VIEW);
    if (fresh) {
      nestChanged = true;
      save(true);
    }
    // Skipped days put the colony's clock ahead of the bar's for a moment: its next run finds nothing owed.
    const skip = skipAhead();
    const minutes = owed(c, Date.now(), config.pace) + skip;
    if (minutes > CARD_FROM_MIN) return catchUp(minutes, skip > 0);
    advance(c, minutes, config.pace);
    goLive();
  };

  /** Start/Pause on the "New colony?" card: a new colony begins, and the old one is not kept. */
  const restart = (): void => {
    tickTimer.cancel();
    colonyTimer.cancel();
    tourTimer.cancel();
    player.stop();
    stopFollowing();
    replayDue = false;
    crowd.ants.length = 0;
    crowd.crumbs.length = 0;
    crowd.sleepersShift = 0;
    endVisit(Date.now());
    // A new colony's first days take the bar a few seconds: its card shows first, so Start is answered at once.
    starting = true;
    draw();
    foundTimer.start(FOUND_AFTER_MS, () => {
      if (stopped) return;
      setView(HOME_VIEW);
      colony = found();
      starting = false;
      nestChanged = true;
      save(true);
      goLive();
    });
  };

  // ------------------------------------------------------------ the controls

  const dropFood = (c: Colony): void => {
    // Food lands on the grass of the top level: from the deep level or the hill, the view goes there first to see it fall.
    if (!onTop()) moveTo(c, { screen: view().screen, level: 0 });
    const result = dropCrumb(c, crowd, rand);
    if (result === "plenty") {
      messages.showToast("ENOUGH FOOD");
      messages.showNote("They have food to carry already");
    } else if (result === "no room") {
      messages.showToast("NO ROOM");
      messages.showNote("No room on the grass just now");
    } else {
      fedSinceSave = true;
      keepFed(BITES);
      drawNest();
      messages.showNote("Food dropped on the grass");
    }
  };

  /**
   * "New colony" in the settings (moved there from a held OK, which could be pressed by accident): turned on, the card
   * asks once, Start: yes, Back: no. It asks again only after the setting was turned off in between (the app cannot
   * turn it off itself). Not while the colony catches up: it asks once it is live.
   */
  const checkNewColony = (): void => {
    if (config.newColony === null || stopped || colony === null) return;
    const asked = newColonyAsked();
    if (!config.newColony) {
      if (asked) markNewColonyAsked(false, report);
      return;
    }
    if (asked || ask.open || player.catching !== null) return;
    markNewColonyAsked(true, report);
    player.stopLapse();
    stopFollowing();
    ask.ask();
  };

  const toggleLapse = (): void => {
    if (player.lapse !== null) return player.stopLapse();
    stopFollowing();
    if (!player.playLapse()) messages.showToast("NOTHING YET");
  };

  const leave = (): void => {
    if (stopped) return;
    // Tips cut short show again next time; a catch-up cut short goes on next time (the colony's clock says how far).
    hints.stop();
    tourTimer.cancel();
    foundTimer.cancel();
    nudgeTimer.cancel();
    antsTimer.cancel();
    keepTimer.cancel();
    ask.cancel();
    saveOnLeave();
    stopped = true;
    tickTimer.cancel();
    colonyTimer.cancel();
    stopWatching();
    player.stop();
    messages.cancel();
    sound.stop();
    screen.close();
    setTimeout(unbind, 0);
  };

  const readInput = createDecoder();
  const unbind = listen("input", (event) => {
    const intent = readInput(event);
    if (stopped || intent === null) return;
    if (intent.kind === "leave") return leave();
    // Any control holds the tour for its whole wait again.
    scheduleTour();
    // A short Back keeps the app open now (it follows an ant), and firmware 1.3.1 takes the app's elements away on a
    // short Back all the same: the next frame is sent whole.
    if (intent.kind === "follow") screen.reset();
    // While the card asks, every control answers it: Back keeps the colony.
    if (ask.answer(intent)) return;
    // While a tip shows, a control only moves on to the next one; Back puts the tips away.
    if (hints.card !== null) {
      if (intent.kind === "follow") hints.end();
      else hints.step(intent.kind === "along");
      return;
    }
    if (colony === null) return;
    // While the colony catches up the controls wait (no day is skipped: the clock never moves on without them); a held
    // Back still leaves. Any control stops a time-lapse.
    if (player.catching !== null) return;
    if (player.lapse !== null) return player.stopLapse();
    if (intent.kind === "food") dropFood(colony);
    else if (intent.kind === "along") turn(colony, intent.delta);
    else if (intent.kind === "job") switchJob();
    else if (intent.kind === "follow") toggleFollow(colony);
    else toggleLapse();
  });

  // ------------------------------------------------------------ the settings

  const stopWatching = watchConfig((next) => {
    if (stopped) return;
    config = next;
    if (colony === null) return open();
    scheduleTour();
    checkNewColony();
    // Not while the colony catches up: the next look at the settings carries it out.
    const skip = player.catching === null ? skipAhead() : 0;
    if (skip > 0) return catchUp(owed(colony, Date.now(), config.pace) + skip, true);
    drawSky();
    drawNest();
    drawAnts();
    draw();
  }, report);
}

main();
