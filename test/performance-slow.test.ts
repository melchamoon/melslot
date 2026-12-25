import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { phones, phoneTime, refresh } from "../tools/performance/device.ts";
import {
  type Load,
  type Played,
  type PressCost,
  type SlowGpu,
  slowDownGpu,
} from "../tools/performance/slow-gpu.ts";
import {
  changes,
  costsByPress,
  heaviest,
  smoothness,
} from "../tools/performance/smoothness.ts";

const cost = (drawn: number, effort: number, screens = 1): PressCost => ({
  action: "start",
  screens,
  pictures: [{ moment: 0, since: 0, place: "skyView", drawn, effort }],
});

/** Runs the page side with a clock of its own. */
function phone({ load, step = refresh }: { load?: Load; step?: number } = {}) {
  let now = 0;
  let lean = false;
  let tick: (now: number) => void = () => {};
  let mark: (entry: { name: string; startTime: number }) => void = () => {};
  let ask: (callback: typeof tick) => void = () => {};
  class Canvas {
    isConnected = true;
    parentElement = null;
    closest = () => ({ id: "skyView" });
  }
  class Context {
    SIGNALED = 1;
    UNSIGNALED = 0;
    canvas = new Canvas();
    fences = new Set<object>();
    viewport(...area: [x: number, y: number, width: number, height: number]) {
      assert.equal(area.length, 4);
    }
    fenceSync() {
      const sync = {};
      this.fences.add(sync);
      return sync;
    }
    /** The real chip is always done at once. */
    getSyncParameter(sync: object) {
      return this.fences.has(sync) ? this.SIGNALED : this.UNSIGNALED;
    }
  }
  const page = {
    performance: { now: () => now },
    requestAnimationFrame: (callback: typeof tick) => (tick = callback),
    document: {
      querySelector: (asked: string) =>
        asked === ".lcd" ? { clientWidth: 100 } : lean ? {} : null,
    },
    HTMLCanvasElement: Canvas,
    WebGL2RenderingContext: Context,
    PerformanceObserver: class {
      constructor(heard: (list: { getEntries: () => object[] }) => void) {
        mark = (entry) => heard({ getEntries: () => [entry] });
      }
      observe() {
        return undefined;
      }
    },
  };
  const played: Played = {
    ...{ shown: [], missed: [], looks: [], lean: [] },
    unknown: 0,
  };
  const window = {
    set played(made: Played) {
      Object.assign(made, played);
    },
    set requestAnimationFrame(wrapped: typeof ask) {
      ask = wrapped;
    },
  };
  // The page side only knows what a page has.
  const known = { ...page, window };
  const run: unknown = runInNewContext(`(${String(slowDownGpu)})`, {
    ...known,
    queueMicrotask,
  });
  assert(typeof run === "function");
  const options: SlowGpu = {
    high: [cost(200 * 100, 10)],
    light: [cost(100 * 50, 4, 0.4)],
    ...{ perEffort: 1, perScreen: 5 },
    ...{ refresh: step, load, timer: false },
  };
  Reflect.apply(run, undefined, [options]);
  mark({ name: "input:start", startTime: now });
  const gl = new Context();
  let width = 0;
  let draw = () => {};
  const again = () => {
    ask(again);
    gl.viewport(0, 0, width, width / 2);
    draw();
  };
  ask(again);
  return {
    gl,
    /** Lets so many refreshes pass and draws in every picture. */
    play: async (refreshes: number, size: number, also = () => {}) => {
      [width, draw] = [size, also];
      for (let i = 0; i < refreshes; i++) {
        now += refresh;
        tick(now);
        // One picture is drawn in one task.
        await Promise.resolve();
      }
    },
    pass: (ms: number) => (now += ms),
    ease: () => (lean = true),
    played,
    /** From the first picture to the end of the last one. */
    all: (): [number, number] => [refresh, now + refresh],
  };
}

await test("遅い GPU は、1コマにかかる時間に合わせて絵の数を減らす", async () => {
  const quick = phone();
  // 10 ms for the canvas and 5 ms for the page fit into a refresh.
  await quick.play(120, 200);
  assert.equal(quick.played.missed.length, 0);
  assert.equal(Math.round(smoothness(quick.played, quick.all()).fps), 60);

  // Twice the time only lets half of them through.
  const slow = phone({ load: { every: 1, lasts: 1, times: 2 } });
  await slow.play(120, 200);
  const { fps, chip, page } = smoothness(slow.played, slow.all());
  assert(Math.abs(fps - 1000 / 30) < 1, String(fps));
  assert(Math.abs(chip - 0.44) < 0.02, String(chip));
  assert(page < 0.02, String(page));
});

await test("画質を下げた分だけ描画が軽くなり、合成の分は残る", async () => {
  const { play: draw, played } = phone();
  await draw(1, 200);
  await draw(1, 100);
  const [[at, full], [later, small]] = played.shown;
  assert.equal(Math.round(full - at), 15);
  assert.equal(Math.round(small - later), 9);
  assert.deepEqual(
    played.looks.map(({ kind, density }) => [kind, density]),
    [
      ["sky", 2],
      ["sky", 1],
    ],
  );
});

await test("ランプを簡略化しているあいだは、画面の合成も軽い", async () => {
  const { play: draw, ease, played } = phone();
  await draw(1, 200);
  ease();
  await draw(1, 200);
  const spent = played.shown.map(([at, done]) => Math.round(done - at));
  assert.deepEqual(spent, [15, 12]);
  assert.deepEqual(
    played.lean.map(([, on]) => on),
    [true],
  );
});

await test("描き終わる時刻まで、ゲームには描画中と伝える", async () => {
  const { gl, play: draw, pass } = phone();
  let sync = {};
  await draw(1, 200, () => (sync = gl.fenceSync()));
  assert.equal(gl.getSyncParameter(sync), gl.UNSIGNALED);
  pass(9);
  assert.equal(gl.getSyncParameter(sync), gl.UNSIGNALED);
  pass(2);
  assert.equal(gl.getSyncParameter(sync), gl.SIGNALED);
});

await test("画面の更新が毎秒30回なら、1つおきに描く", async () => {
  const { play: draw, played, all } = phone({ step: refresh * 2 });
  await draw(120, 200);
  const { fps, page } = smoothness(played, all(), refresh * 2);
  assert.equal(Math.round(fps), 30);
  assert(page < 0.02, String(page));
});

await test("止まった時間は、GPU の分と画面の処理の分に分ける", () => {
  const begun = [0, 1, 2, 9, 10, 11].map((i) => i * refresh);
  const { longest, chip, page, fps } = smoothness(
    {
      shown: begun.map((at) => [at, at + 5]),
      missed: [3 * refresh, 4 * refresh],
    },
    [0, 12 * refresh],
  );
  assert.equal(Math.round(longest), Math.round(7 * refresh));
  assert.equal(chip, 2 / 12);
  assert(Math.abs(page - 4 / 12) < 1e-9);
  assert(Math.abs(fps - 30) < 1e-9);
});

await test("画質の上げ下げと、行き来した回数を数える", () => {
  const looks = [2, 1, 2, 1, 0.5].map((density, i) => ({
    ...{ at: i, kind: "title" as const },
    ...{ density, pictures: 10 },
  }));
  assert.deepEqual(changes(looks, "title"), {
    down: 3,
    up: 1,
    turns: 2,
    sharp: 0.4,
    least: 0.5,
    final: 0.5,
  });
  assert.equal(changes(looks, "sky"), undefined);
});

await test("描画量は押した操作ごとに分け、端末の時間に直す", () => {
  const presses = ["start", "end"].map((action, i) => ({
    action,
    at: 100 + i * 100,
  }));
  const tries = { whole: [30], bare: [10], reference: [10] };
  const picture = { width: 4, height: 2, drawn: 8, place: "title", load: 100 };
  const costs = costsByPress({
    presses,
    frames: [{ at: 150, screens: 3, passes: 1, extra: [] }],
    drawings: [
      [{ at: 160, tries, ...picture }],
      [{ at: 90, tries, ...picture }],
    ],
  });
  assert.deepEqual(costs, [
    {
      action: "start",
      screens: 3,
      pictures: [
        { moment: 0, since: 60, place: "title", drawn: 8, effort: 200 },
      ],
    },
  ]);
  const [mid, old] = [phones.mid, phones.old].map((one) =>
    heaviest(costs, one),
  );
  assert(mid && old && old.canvas > mid.canvas * 2.8);
  assert(old.page > mid.page * 2.8);
});

await test("最も重い時点は、同時に描いた絵だけを足し、1回だけの突出は数えない", () => {
  const efforts = [
    [1, 1],
    [1, 9],
    [2, 2],
    [2, 3],
    [1, 1],
  ];
  const pictures = efforts.flatMap((both, moment) =>
    both.map((effort, i) => ({
      ...{ moment, since: moment * 100, place: ["skyView", "title"][i] },
      ...{ drawn: 1, effort },
    })),
  );
  const found = heaviest([{ action: "start", pictures }], phones.mid);
  assert(found);
  assert(Math.abs(found.canvas / phoneTime(5, phones.mid) - 1) < 1e-9);
});
