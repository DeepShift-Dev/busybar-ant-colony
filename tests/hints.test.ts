// The first launch's tips (src/hints.ts), in the shared form of every app: each control moves on one card and does
// nothing else, a turn of the wheel counts once, Back puts them away (and they count as seen), and an app closed
// mid-cards shows them again. "Show tips: Always" shows them at every launch. Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { HINT_CARDS } from "../src/front.ts";
import { CARD_MS, TURN_GUARD_MS, createHints } from "../src/hints.ts";

function tips(seenBefore = false) {
  let clock = 0;
  const state = { seen: seenBefore, marks: 0 };
  const hints = createHints(() => state.seen, () => ((state.seen = true), (state.marks += 1)), () => {}, () => clock);
  return { hints, state, tick: (ms: number) => (clock += ms) };
}

test("each control moves on one card, a turn counts once in 0.6 s, and the last card ends them, seen", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { hints, state, tick } = tips();
  hints.begin(false);
  assert.equal(hints.card, 0);
  hints.step(false);
  assert.equal(hints.card, 1, "a press moves on one card");
  hints.step(true);
  assert.equal(hints.card, 1, "a turn right after a card came up counts for nothing");
  tick(TURN_GUARD_MS);
  hints.step(true);
  assert.equal(hints.card, 2, "a turn after 0.6 s moves on one card");
  for (let k = 3; k < HINT_CARDS; k += 1) hints.step(false);
  assert.equal(hints.card, HINT_CARDS - 1);
  assert.equal(state.marks, 0, "not seen until the last card has shown");
  hints.step(false);
  assert.equal(hints.card, null);
  assert.equal(state.marks, 1);
});

test("the cards move on by themselves too, and Back puts them away, seen", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { hints, state } = tips();
  hints.begin(false);
  t.mock.timers.tick(CARD_MS);
  assert.equal(hints.card, 1);
  hints.end();
  assert.equal(hints.card, null);
  assert.equal(state.marks, 1);
});

test("an app closed mid-cards shows them again; once seen they stay away, unless Show tips is Always", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const first = tips();
  first.hints.begin(false);
  first.hints.step(false);
  first.hints.stop();
  assert.equal(first.state.marks, 0, "leaving mid-cards does not count them seen");
  const again = tips(true);
  again.hints.begin(false);
  assert.equal(again.hints.card, null, "seen: no tips");
  again.hints.begin(true);
  assert.equal(again.hints.card, 0, "Always: the tips at every launch");
});
