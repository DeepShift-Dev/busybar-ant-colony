// What each control means (src/input.ts) and where the wheel goes (src/follow.ts). Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { ANT_ROUTE, antScreens, jobName, nextJob, nextTourStop, NOBODY, QUEEN, stepInOrder, stepPlace, WHEEL_JOBS } from "../src/follow.ts";
import { decode } from "../src/input.ts";

test("Start drops food, OK switches the wheel's way, Back follows an ant, a held Back leaves, on a short press; a held Start/Pause is the time-lapse", () => {
  assert.deepEqual(decode({ key: "start", action: "short" }), { kind: "food" });
  assert.deepEqual(decode({ key: "ok", action: "short" }), { kind: "job" });
  assert.deepEqual(decode({ key: "back", action: "short" }), { kind: "follow" });
  assert.deepEqual(decode({ key: "start", action: "long" }), { kind: "lapse" });
  assert.deepEqual(decode({ key: "back", action: "long" }), { kind: "leave" }, "Back held leaves (where the bar lets the app hear it)");
  for (const action of ["press", "release", "long", "repeat"]) {
    for (const key of ["start", "ok", "back"]) {
      if ((key === "start" || key === "back") && action === "long") continue;
      assert.equal(decode({ key, action }), null, `${key} ${action}`);
    }
  }
});

test("every click of the wheel moves along; a click without a direction does nothing", () => {
  assert.deepEqual(decode({ key: "encoder", action: "clockwise", delta: 1 }), { kind: "along", delta: 1 });
  assert.deepEqual(decode({ key: "encoder", action: "counterclockwise", delta: -1 }), { kind: "along", delta: -1 });
  assert.equal(decode({ key: "encoder", action: "clockwise", delta: 0 }), null);
});

test("OK switches the wheel between scrolling across and up and down", () => {
  assert.deepEqual(WHEEL_JOBS.map(nextJob), ["updown", "across"]);
  assert.deepEqual(WHEEL_JOBS.map(jobName), ["ACROSS", "UP-DOWN"]);
});

test("in the ants job the wheel goes on past a screen's last ant to the next screen with ants, top then deep", () => {
  assert.equal(ANT_ROUTE.length, 8);
  assert.deepEqual(antScreens(1, 0, 1)[0], [2, 0], "from Top 2, Top 3 next");
  assert.deepEqual(antScreens(3, 0, 1)[0], [3, 1], "from Top 4, down to Deep 4");
  assert.deepEqual(antScreens(0, 1, 1), [], "Deep 1 is the end");
  assert.deepEqual(antScreens(1, 0, -1), [[0, 0]], "back from Top 2: Top 1, then the end");
  assert.deepEqual(antScreens(1, -1, 1)[0], [1, 0], "from a hill, the top screen under it first");
});

test("on a screen the ants job goes through a fixed order, each ant once, newcomers last, and says when it is past either end", () => {
  const targets = [{ id: 7, x: 140 }, { id: QUEEN, x: 120 }, { id: 3, x: 80 }];
  let step = stepInOrder([], targets, NOBODY, 1);
  assert.deepEqual([step.order, step.followed, step.end], [[3, QUEEN, 7], 3, false], "left to right, the queen among the ants");
  // Ant 7 walks to the far left and ant 9 comes in: the order stays, 9 goes on the end.
  const moved = [{ id: 7, x: 10 }, { id: QUEEN, x: 120 }, { id: 3, x: 80 }, { id: 9, x: 50 }];
  step = stepInOrder(step.order, moved, 3, 1);
  assert.deepEqual([step.order, step.followed], [[3, QUEEN, 7, 9], QUEEN]);
  step = stepInOrder(step.order, moved, QUEEN, 1);
  assert.equal(step.followed, 7, "the one that walked left is still next, not shown twice");
  step = stepInOrder(step.order, moved, 9, 1);
  assert.deepEqual([step.followed, step.end], [9, true], "past the last: the next screen (main.ts)");
  // An ant gone from the screen is passed over.
  step = stepInOrder([3, QUEEN, 7, 9], [{ id: 3, x: 80 }, { id: 9, x: 50 }], 3, 1);
  assert.equal(step.followed, 9);
  assert.deepEqual(stepInOrder([3, 7], [{ id: 3, x: 1 }, { id: 7, x: 2 }], 3, -1).end, true, "before the first: the screen before");
  assert.deepEqual(stepInOrder([], [], NOBODY, 1).end, true, "nobody on the screen: the next screen");
});

test("a step either way stays inside its range and says when it is at an end", () => {
  assert.equal(stepPlace(1, 1, 0, 3), 2);
  assert.equal(stepPlace(1, -1, 0, 3), 0);
  assert.equal(stepPlace(3, 1, 0, 3), null);
  assert.equal(stepPlace(0, -1, 0, 3), null);
  // Levels: from the highest down to the deep level, clockwise going down.
  assert.equal(stepPlace(-1, 1, -1, 1), 0);
  assert.equal(stepPlace(0, -1, -1, 1), -1);
  assert.equal(stepPlace(-1, -1, -1, 1), null);
  assert.equal(stepPlace(1, 1, -1, 1), null);
});

test("the tour goes to the next busy screen along the ants' route, round and round, and nowhere when no other is busy", () => {
  // Floor cells on each screen, top level first: the nest has spread over top 2, top 3 and deep 3.
  const floors = [0, 40, 30, 2, 0, 0, 25, 0];
  assert.deepEqual(nextTourStop(floors, 1, 0, 15), [2, 0], "top 2 to top 3");
  assert.deepEqual(nextTourStop(floors, 2, 0, 15), [2, 1], "top 3 to deep 3 (top 4 has too little)");
  assert.deepEqual(nextTourStop(floors, 2, 1, 15), [1, 0], "deep 3 round to top 2");
  assert.deepEqual(nextTourStop(floors, 1, -1, 15), [2, 0], "from a hill, on from its top screen");
  assert.deepEqual(nextTourStop(floors, 0, 0, 15), [1, 0], "from a screen not dug yet, to the next busy one");
  assert.equal(nextTourStop([0, 40, 0, 0, 0, 0, 0, 0], 1, 0, 15), null, "one busy screen: the tour stays");
  assert.deepEqual(nextTourStop([0, 40, 0, 0, 0, 0, 0, 0], 1, -1, 15), [1, 0], "but from its hill, down to it");
});
