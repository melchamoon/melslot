import assert from "node:assert/strict";
import test from "node:test";
import { silhouette } from "../src/light-guide-lines.ts";
import {
  type Etcher,
  finishGuide,
  mountEngraving,
  layer,
} from "../src/light-guide-finish.ts";

function stubWorker() {
  const sent: unknown[] = [];
  const status = { terminated: 0 };
  const worker: Worker = Object.assign(new EventTarget(), {
    onerror: null,
    onmessage: null,
    onmessageerror: null,
    postMessage: (message: unknown) => sent.push(message),
    terminate: () => status.terminated++,
  });
  function deliver(count: number, missing = -1) {
    const data = Array.from({ length: count }, (_, index) => {
      const pixels = new Uint8ClampedArray(960 * 540 * 4);
      if (index !== missing) pixels[(270 * 960 + 123) * 4 + 3] = 255;
      return pixels;
    });
    worker.onmessage?.(new MessageEvent("message", { data }));
  }
  const etcher: Etcher = {
    hire: () => worker,
    discard: () => worker.terminate(),
  };
  return { etcher, deliver, sent, status };
}

await test("導光板は発光色と白芯の要否だけを送り、共通の白芯があれば色面だけを受け取る", () => {
  for (const tone of ["silver", "cyan", "rainbow"] as const) {
    for (const white of [true, false]) {
      const { etcher, deliver, sent, status } = stubWorker();
      let copies = 0;
      const stop = finishGuide(
        tone,
        white,
        (prism, lines) => {
          copies++;
          assert(prism);
          assert.equal(!!lines, white);
        },
        etcher,
      );
      assert.deepEqual(sent, [{ tone, white }]);
      assert.equal(copies, 0);
      deliver(white ? 2 : 1);
      assert.equal(copies, 1);
      // The next plate goes to the same worker.
      stop?.();
      assert.deepEqual(status, { terminated: 0 });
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
    first.etcher,
  );
  cancel?.();
  const done = finishGuide(
    "rainbow",
    true,
    () => visible.push("rainbow"),
    second.etcher,
  );
  second.deliver(2);
  first.deliver(2);
  cancel?.();
  done?.();
  assert.deepEqual(visible, ["rainbow"]);
  assert.deepEqual(first.status, { terminated: 1 });
  assert.deepEqual(second.status, { terminated: 0 });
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
  const broken: Etcher = {
    hire() {
      throw new Error("worker disabled");
    },
    discard() {},
  };
  for (const etcher of [undefined, broken]) {
    const cancel = finishGuide(
      "cyan",
      true,
      () => assert.fail("late paint"),
      etcher,
    );
    cancel?.();
  }
  const { etcher, deliver } = stubWorker();
  const stop = finishGuide(
    "silver",
    false,
    () => assert.fail("late paint"),
    etcher,
  );
  deliver(0);
  stop?.();
  // A transparent prism or a missing white core must not replace either
  // of the visible first-pass layers, even with the correct dimensions.
  for (const missing of [0, 1]) {
    const blank = stubWorker();
    const cancel = finishGuide(
      "rainbow",
      true,
      () => assert.fail("transparent engraving"),
      blank.etcher,
    );
    blank.deliver(2, missing);
    assert.equal(blank.status.terminated, 1);
    cancel?.();
  }
  assert.deepEqual(aborted, [1, 2, 3, 4, 5]);
  assert.deepEqual(layers, [
    "guide-prism",
    "guide-core",
    "guide-prism",
    "guide-core",
    "guide-prism",
    "guide-prism",
    "guide-core",
    "guide-prism",
    "guide-core",
  ]);
});

await test("導光板の色線・白芯・走光を一緒に明滅させ、顔の暗い下地を明滅から除く", (t) => {
  class Element {
    className = "";
    tag: string;
    props = new Map<string, string>();
    children: Element[] = [];
    constructor(tag: string) {
      this.tag = tag;
    }
    setAttribute(key: string, value: string) {
      this.props.set(key, value);
    }
    append(...nodes: Element[]) {
      this.children.push(...nodes);
    }
  }
  const prior = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: {
      createElement: (tag: string) => new Element(tag),
      createElementNS: (ns: string, tag: string) => {
        assert.equal(ns, "http://www.w3.org/2000/svg");
        return new Element(tag);
      },
    },
  });
  t.after(() => {
    if (prior) Object.defineProperty(globalThis, "document", prior);
    else Reflect.deleteProperty(globalThis, "document");
  });

  // Cached canvases can be used again for the next presentation.
  const prism = layer("guide-prism");
  const core = layer("guide-core");
  const current = layer("guide-current");
  let previous: Element | undefined;
  for (const trace of [current, undefined, current]) {
    const plate = document.createElement("div");
    mountEngraving(plate, prism, core, trace);
    assert(plate instanceof Element);
    const tree: Element = plate;
    assert.equal(tree.children.length, 2);
    const [shade, engraving] = tree.children;
    assert.equal(shade.tag, "svg");
    assert.equal(shade.props.get("class"), "guide-shade");
    assert.equal(shade.props.get("viewBox"), "0 0 960 540");
    assert.equal(shade.props.get("preserveAspectRatio"), "none");
    assert.equal(shade.children[0].props.get("d"), silhouette);
    assert.notEqual(engraving, previous);
    assert.equal(engraving.className, "guide-engraving");
    assert.deepEqual(
      engraving.children,
      trace ? [prism, core, trace] : [prism, core],
    );
    previous = engraving;
  }
});
