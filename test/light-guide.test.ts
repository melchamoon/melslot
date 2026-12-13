import assert from "node:assert/strict";
import test from "node:test";
import { finishGuide } from "../src/light-guide-finish.ts";

function stubWorker() {
  const sent: unknown[] = [];
  const status = { closed: 0, terminated: 0 };
  const worker: Worker = Object.assign(new EventTarget(), {
    onerror: null,
    onmessage: null,
    onmessageerror: null,
    postMessage: (message: unknown) => sent.push(message),
    terminate: () => status.terminated++,
  });
  function deliver(count: number) {
    const data = Array.from({ length: count }, () => ({
      close: () => status.closed++,
    }));
    worker.onmessage?.(new MessageEvent("message", { data }));
  }
  return { worker, deliver, sent, status };
}

await test("導光板は発光色と白芯の要否だけを送り、共通の白芯があれば色面だけを受け取る", () => {
  for (const tone of ["silver", "cyan", "rainbow"] as const) {
    for (const white of [true, false]) {
      const { worker, deliver, sent, status } = stubWorker();
      let copies = 0;
      const stop = finishGuide(
        tone,
        white,
        (prism, lines) => {
          copies++;
          assert(prism);
          assert.equal(!!lines, white);
        },
        () => worker,
      );
      assert.deepEqual(sent, [{ tone, white }]);
      assert.equal(copies, 0);
      deliver(white ? 2 : 1);
      assert.equal(copies, 1);
      stop?.();
      assert.deepEqual(status, { closed: white ? 2 : 1, terminated: 1 });
    }
  }
});

await test("途中で消灯した導光板の遅延応答が次の発光を上書きしない", () => {
  const first = stubWorker();
  const second = stubWorker();
  const visible: string[] = [];
  const cancel = finishGuide(
    "silver",
    true,
    () => visible.push("silver"),
    () => first.worker,
  );
  cancel?.();
  const done = finishGuide(
    "rainbow",
    true,
    () => visible.push("rainbow"),
    () => second.worker,
  );
  second.deliver(2);
  first.deliver(2);
  cancel?.();
  done?.();
  assert.deepEqual(visible, ["rainbow"]);
  for (const status of [first.status, second.status])
    assert.deepEqual(status, { closed: 2, terminated: 1 });
});

await test("ワーカーを作れない環境でも初回レバーでは点刻処理を始めず、消灯時に次フレームを止める", (t) => {
  let frame = 0;
  const aborted: number[] = [];
  const layers: string[] = [];
  const overrides = {
    requestAnimationFrame: () => ++frame,
    cancelAnimationFrame: (id: number) => aborted.push(id),
    document: {
      createElement(tag: string) {
        assert.equal(tag, "canvas");
        return {
          className: "",
          getContext() {
            layers.push(this.className);
            return {};
          },
        };
      },
    },
  };
  for (const [key, value] of Object.entries(overrides)) {
    const prior = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (prior) Object.defineProperty(globalThis, key, prior);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  const broken = () => {
    throw new Error("worker disabled");
  };
  for (const create of [undefined, broken]) {
    const cancel = finishGuide(
      "cyan",
      true,
      () => assert.fail("late paint"),
      create,
    );
    cancel?.();
  }
  const { worker, deliver } = stubWorker();
  const stop = finishGuide(
    "silver",
    false,
    () => assert.fail("late paint"),
    () => worker,
  );
  deliver(0);
  stop?.();
  assert.deepEqual(aborted, [1, 2, 3]);
  assert.deepEqual(layers, [
    "guide-prism",
    "guide-core",
    "guide-prism",
    "guide-core",
    "guide-prism",
  ]);
});
