// The screen helper (src/screen.ts) against a stand-in bar: what it sends, and how it lives through refusals.
// Firmware 1.5.1 answers 409 to every draw and clear while a BUSY or custom timer runs; the emulator has no 1.5.1,
// so this is where that is tested. Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { type Displays, type Element, OFF_X, RETRY_MS, createScreen } from "../src/screen.ts";

interface Call {
  readonly kind: "draw" | "clear";
  readonly ids: readonly string[] | undefined;
}

/** A bar that writes down each request, and refuses them all while `refusing` holds an error. */
function standIn(): Displays & { calls: Call[]; refusing: unknown } {
  const bar = {
    calls: [] as Call[],
    refusing: undefined as unknown,
    async DisplayDraw(params: Parameters<Displays["DisplayDraw"]>[0]) {
      bar.calls.push({ kind: "draw", ids: params.elements?.map((e) => e.id) });
      if (bar.refusing !== undefined) throw bar.refusing;
    },
    async DisplayClear(params?: Parameters<Displays["DisplayClear"]>[0]) {
      bar.calls.push({ kind: "clear", ids: params?.element_ids });
      if (bar.refusing !== undefined) throw bar.refusing;
    },
  };
  return bar;
}

const text = (id: string, words: string): Element => ({ id, type: "text", text: words, font: "small", color: "#FFFFFFFF", x: 1, y: -1, align: "top_left" });
/** Lets the screen's pending requests run to the end. */
const settle = () => new Promise<void>((done) => setImmediate(done));
const lowPriority = () => Object.assign(new Error("not cleared due to low priority"), { status: 409 });

test("sends only the elements that changed, then takes away the ones a frame no longer has", async () => {
  const bar = standIn();
  const screen = createScreen("app", bar, () => assert.fail("nothing to report"));
  screen.show([text("a", "one"), text("b", "two")]);
  await settle();
  screen.show([text("a", "one"), text("c", "three")]);
  await settle();
  assert.deepEqual(bar.calls, [
    { kind: "draw", ids: ["a", "b"] },
    { kind: "draw", ids: ["b", "c"] },
    { kind: "clear", ids: ["b"] },
  ]);
});

test("a frame swaps in one request: what goes is moved off the display with the new, and cleared only after", async () => {
  const drawn: Element[][] = [];
  const order: string[] = [];
  const bar: Displays = {
    async DisplayDraw(params) {
      drawn.push([...(params.elements ?? [])]);
      order.push("draw");
    },
    async DisplayClear(params) {
      order.push(`clear ${params?.element_ids?.join(",") ?? "all"}`);
    },
  };
  const screen = createScreen("app", bar, () => assert.fail("nothing to report"));
  const picture: Element = { id: "p", type: "xpmbitmap", data: "! XPM2\n1 1 1 1\n# c #FFFFFF\n#", x: 3, y: 2, align: "top_left", z_index: 9 };
  screen.show([text("old", "Press Start"), picture, text("keep", "same")]);
  await settle();
  screen.show([text("new", "New colony?"), text("keep", "same")]);
  await settle();
  // The second frame: one draw with both gone elements at OFF_X (as they were, only moved) and the new one; no clear before it.
  assert.deepEqual(order, ["draw", "draw", "clear old,p"]);
  const swap = drawn[1];
  assert.deepEqual(swap.map((e) => e.id), ["old", "p", "new"]);
  assert.deepEqual(swap[0], { ...text("old", "Press Start"), x: OFF_X });
  assert.deepEqual(swap[1], { ...picture, x: OFF_X });
  assert.equal(swap[2].x, 1);
  // The element that stayed the same is not sent again.
  assert.ok(!swap.some((e) => e.id === "keep"));
});

test("when the gone and the new elements pass 20, the gone ones all lead the first request", async () => {
  const bar = standIn();
  const screen = createScreen("app", bar, () => assert.fail("nothing to report"));
  screen.show(Array.from({ length: 12 }, (_, i) => text(`old${i}`, `${i}`)));
  await settle();
  bar.calls.length = 0;
  screen.show(Array.from({ length: 15 }, (_, i) => text(`new${i}`, `${i}`)));
  await settle();
  assert.deepEqual(bar.calls.map((c) => c.kind), ["draw", "draw", "clear"]);
  const first = bar.calls[0].ids ?? [];
  assert.equal(first.length, 20);
  assert.deepEqual(first.slice(0, 12), Array.from({ length: 12 }, (_, i) => `old${i}`));
  assert.equal(bar.calls[1].ids?.length, 7);
});

test("an element moved off and wanted again in the next frame is drawn again where it belongs", async () => {
  const drawn: Element[][] = [];
  const bar: Displays = { async DisplayDraw(params) { drawn.push([...(params.elements ?? [])]); }, async DisplayClear() {} };
  const screen = createScreen("app", bar, () => assert.fail("nothing to report"));
  screen.show([text("a", "one")]);
  await settle();
  screen.show([text("b", "two")]);
  await settle();
  screen.show([text("a", "one")]);
  await settle();
  assert.deepEqual(drawn[2].map((e) => [e.id, e.x]), [["b", OFF_X], ["a", 1]]);
});

test("a big frame goes in parts of at most 20 elements", async () => {
  const bar = standIn();
  const screen = createScreen("app", bar, () => assert.fail("nothing to report"));
  screen.show(Array.from({ length: 45 }, (_, i) => text(`e${i}`, `${i}`)));
  await settle();
  assert.deepEqual(bar.calls.map((c) => c.ids?.length), [20, 20, 5]);
});

test("a refused clear (409, a BUSY timer running) is not reported; the newest frame goes again whole, after a clear", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const bar = standIn();
  const reports: unknown[] = [];
  const screen = createScreen("app", bar, (err) => reports.push(err));
  screen.show([text("a", "one"), text("b", "two")]);
  await settle();
  bar.refusing = lowPriority();
  screen.show([text("a", "one")]); // b goes: its clear is refused
  await settle();
  // While the refused frame waits, newer frames are kept but nothing is sent.
  const before = bar.calls.length;
  screen.show([text("a", "uno")]);
  screen.show([text("a", "eins")]);
  await settle();
  assert.equal(bar.calls.length, before);
  // Still refused after RETRY_MS: one more try, then another wait.
  t.mock.timers.tick(RETRY_MS);
  await settle();
  assert.deepEqual(bar.calls.slice(before), [{ kind: "clear", ids: undefined }]);
  // The timer has ended: the next try clears the displays and sends the newest frame whole.
  bar.refusing = undefined;
  t.mock.timers.tick(RETRY_MS);
  await settle();
  assert.deepEqual(bar.calls.slice(before + 1), [
    { kind: "clear", ids: undefined },
    { kind: "draw", ids: ["a"] },
  ]);
  assert.deepEqual(reports, []);
  // And it carries on as before: only changes are sent.
  screen.show([text("a", "eins"), text("d", "four")]);
  await settle();
  assert.deepEqual(bar.calls.at(-1), { kind: "draw", ids: ["d"] });
});

test("a refused draw is handled the same way", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const bar = standIn();
  const reports: unknown[] = [];
  const screen = createScreen("app", bar, (err) => reports.push(err));
  bar.refusing = Object.assign(new Error("Not drawn due to low priority"), { status: 409 });
  screen.show([text("a", "one")]);
  await settle();
  assert.deepEqual(bar.calls, [{ kind: "draw", ids: ["a"] }]);
  bar.refusing = undefined;
  t.mock.timers.tick(RETRY_MS);
  await settle();
  assert.deepEqual(bar.calls.slice(1), [
    { kind: "clear", ids: undefined },
    { kind: "draw", ids: ["a"] },
  ]);
  assert.deepEqual(reports, []);
});

test("any other failure is reported once for a run of them, and again only after a request went through", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const bar = standIn();
  const reports: unknown[] = [];
  const screen = createScreen("app", bar, (err) => reports.push(err));
  bar.refusing = new Error("Inactivity timeout");
  screen.show([text("a", "one")]);
  await settle();
  for (let i = 0; i < 3; i += 1) {
    t.mock.timers.tick(RETRY_MS);
    await settle();
  }
  assert.equal(reports.length, 1);
  bar.refusing = undefined;
  t.mock.timers.tick(RETRY_MS);
  await settle();
  bar.refusing = new Error("Inactivity timeout");
  screen.show([text("a", "two")]);
  await settle();
  assert.equal(reports.length, 2);
});

test("after close, a refused frame is not sent again", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const bar = standIn();
  const screen = createScreen("app", bar, () => {});
  bar.refusing = lowPriority();
  screen.show([text("a", "one")]);
  await settle();
  screen.close();
  bar.refusing = undefined;
  t.mock.timers.tick(RETRY_MS * 3);
  await settle();
  assert.equal(bar.calls.length, 1);
});

test("after a reset (firmware 1.3.1 took the elements away on Back), the next frame goes whole in one swap, with no clear first", async () => {
  const bar = standIn();
  const screen = createScreen("app", bar, () => assert.fail("nothing to report"));
  screen.show([text("a", "one"), text("b", "two")]);
  await settle();
  screen.reset();
  screen.show([text("a", "one"), text("c", "three")]);
  await settle();
  // "a" did not change but goes again (the bar may have lost it); "b" goes off the display in the same request.
  assert.deepEqual(bar.calls.slice(1), [
    { kind: "draw", ids: ["b", "a", "c"] },
    { kind: "clear", ids: ["b"] },
  ]);
  // The frame after is back to only what changed.
  screen.show([text("a", "one"), text("c", "four")]);
  await settle();
  assert.deepEqual(bar.calls.slice(3), [{ kind: "draw", ids: ["c"] }]);
});

test("a request a reset overtook is refused (its elements are gone): it is not reported, and the newest frame goes whole at once", async () => {
  const bar = standIn();
  const screen = createScreen("app", bar, () => assert.fail("nothing to report"));
  screen.show([text("a", "one"), text("b", "two")]);
  await settle();
  // b goes (moved off, then cleared); the bar has just taken every element away, and the request is refused.
  bar.refusing = Object.assign(new Error("one of element_ids is non-existent"), { status: 400 });
  screen.show([text("a", "one")]);
  screen.reset();
  bar.refusing = undefined;
  screen.show([text("a", "one"), text("c", "three")]);
  await settle();
  assert.deepEqual(bar.calls.slice(1), [
    { kind: "draw", ids: ["b"] },
    { kind: "clear", ids: undefined },
    { kind: "draw", ids: ["a", "c"] },
  ]);
});

test("it says when a frame waits behind the one on its way (the time-lapse waits then), and not otherwise", async () => {
  const bar = standIn();
  const screen = createScreen("app", bar, () => assert.fail("nothing to report"));
  assert.equal(screen.behind, false);
  screen.show([text("a", "one")]);
  assert.equal(screen.behind, false, "the first frame is on its way at once");
  screen.show([text("a", "two")]);
  assert.equal(screen.behind, true, "the second waits for the first");
  await settle();
  await settle();
  assert.equal(screen.behind, false, "both sent");
  assert.deepEqual(bar.calls.map((c) => c.kind), ["draw", "draw"], "and neither was skipped");
});
