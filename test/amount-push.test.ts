import test from "node:test";
import assert from "node:assert/strict";
import { bindAmountPush } from "../src/amount-push.ts";

function harness() {
  const win = new EventTarget();
  const doc = Object.assign(new EventTarget(), {
    defaultView: win,
    hidden: false,
  });
  let held: number | undefined;
  const button = Object.assign(new EventTarget(), {
    ownerDocument: doc,
    hidden: false,
    isConnected: true,
    setPointerCapture: (id: number) => {
      held = id;
    },
    getBoundingClientRect: () => ({ left: 5, top: 5, right: 55, bottom: 55 }),
  });
  const emit = (type: string, detail = 1, pointerId = 1) =>
    button.dispatchEvent(
      Object.assign(new Event(type), {
        pointerId,
        detail,
        isPrimary: true,
        button: 0,
        clientX: 0,
        clientY: 14,
      }),
    );
  let hits = 0,
    active = true;
  const close = bindAmountPush(
    button,
    () => active,
    () => hits++,
  );
  return {
    win,
    doc,
    emit,
    close,
    hits: () => hits,
    held: () => held,
    pause: () => {
      active = false;
    },
  };
}

await test("PUSHは接触で1回。長押しで繰り返し、リリース時のclickと二重に数えない", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const h = harness();
  h.emit("pointerdown");
  assert.equal(h.held(), 1);
  assert.equal(h.hits(), 1);
  t.mock.timers.tick(269);
  assert.equal(h.hits(), 1);
  t.mock.timers.tick(1);
  t.mock.timers.tick(70);
  assert.equal(h.hits(), 3);
  h.emit("pointerup");
  h.emit("click");
  t.mock.timers.tick(1000);
  assert.equal(h.hits(), 3);
  h.emit("click", 0);
  assert.equal(h.hits(), 4);
  h.close();
});
await test("PUSHの領域外、キャンセル、中断、非表示、確定後は連打が残らない", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  for (const event of [
    "pointermove",
    "pointercancel",
    "lostpointercapture",
    "blur",
    "visibilitychange",
    "pagehide",
    "end",
    "unbind",
  ]) {
    const h = harness();
    h.emit("pointerdown");
    h.emit("pointerup", 1, 2);
    t.mock.timers.tick(270);
    assert.equal(h.hits(), 2);
    if (event === "blur" || event === "pagehide")
      h.win.dispatchEvent(new Event(event));
    else if (event === "visibilitychange")
      h.doc.dispatchEvent(new Event(event));
    else if (event === "end") h.pause();
    else if (event === "unbind") h.close();
    else h.emit(event);
    t.mock.timers.tick(500);
    assert.equal(h.hits(), 2, event);
    h.close();
  }
});
