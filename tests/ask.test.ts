// Starting a new colony (src/ask.ts, src/input.ts): it is no longer a control (a held OK could be pressed by
// accident); the "New colony" setting opens a card that asks, and only Start/Pause on that card starts over. Events
// are fed in as the BUSY Bar sends them. Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { ASK_MS, createAsk } from "../src/ask.ts";
import { type InputEvent, type Intent, createDecoder } from "../src/input.ts";

/** The app's input handling, cut down to the card: what reached the app, and how often a new colony was started. */
function app() {
  const read = createDecoder();
  const state = { startedOver: 0, intents: [] as Intent["kind"][] };
  const ask = createAsk(() => (state.startedOver += 1), () => {});
  const send = (...events: InputEvent[]): void => {
    for (const event of events) {
      const intent = read(event);
      if (intent === null || ask.answer(intent)) continue;
      state.intents.push(intent.kind);
    }
  };
  return { ask, state, send };
}

const press = (key: string): InputEvent[] => [{ key, action: "press" }, { key, action: "short" }, { key, action: "release" }];
/** A button held for `repeats` repeats: about 0.3 s, then 0.15 s a repeat. */
const hold = (key: string, repeats: number): InputEvent[] => [
  { key, action: "press" },
  { key, action: "long" },
  ...Array.from({ length: repeats }, () => ({ key, action: "repeat" })),
  { key, action: "release" },
];
const turn = (delta: number): InputEvent => ({ key: "encoder", action: delta > 0 ? "clockwise" : "counterclockwise", delta });

test("no control asks for a new colony: OK held however long switches the wheel's job once, and the card stays shut", () => {
  const { ask, state, send } = app();
  send(...hold("ok", 12), ...hold("ok", 2), ...hold("start", 20), ...hold("ok", 0));
  assert.equal(ask.open, false);
  assert.equal(state.startedOver, 0);
  assert.deepEqual(state.intents, ["job", "job", "lapse", "job"]);
  // A quick press of OK switches the wheel's job, Start/Pause drops food, and Back held a moment still leaves.
  send(...press("ok"), ...press("start"), { key: "back", action: "press" }, { key: "back", action: "long" }, { key: "back", action: "release" });
  assert.deepEqual(state.intents, ["job", "job", "lapse", "job", "job", "food", "leave"]);
});

test("Back on the card keeps the colony and does nothing else; Back again follows an ant", () => {
  const { ask, state, send } = app();
  ask.ask();
  send(...press("back"));
  assert.equal(ask.open, false);
  assert.equal(state.startedOver, 0);
  assert.deepEqual(state.intents, []);
  send(...press("back"));
  assert.deepEqual(state.intents, ["follow"]);
});

test("only Start/Pause on the card starts over, pressed or held: the wheel, OK (quick or slow) keep the colony", () => {
  const { ask, state, send } = app();
  ask.ask();
  send(turn(1));
  assert.equal(ask.open, false, "the wheel keeps the colony");
  ask.ask();
  send(...press("ok"));
  assert.equal(ask.open, false, "OK keeps the colony");
  ask.ask();
  send(...hold("ok", 2));
  assert.equal(ask.open, false, "a slow OK keeps the colony");
  assert.equal(state.startedOver, 0);
  ask.ask();
  send(...press("start"));
  assert.equal(ask.open, false);
  assert.equal(state.startedOver, 1);
  ask.ask();
  send(...hold("start", 4));
  assert.equal(state.startedOver, 2, "a slow press of Start/Pause is still yes");
  assert.deepEqual(state.intents, [], "no control did its usual job while the card asked");
});

test("nobody answering closes the card after a while, keeping the colony", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { ask, state, send } = app();
  ask.ask();
  t.mock.timers.tick(ASK_MS - 1);
  assert.equal(ask.open, true);
  t.mock.timers.tick(1);
  assert.equal(ask.open, false);
  send(...press("start"));
  assert.equal(state.startedOver, 0);
  assert.deepEqual(state.intents, ["food"], "Start/Pause drops food again");
});
