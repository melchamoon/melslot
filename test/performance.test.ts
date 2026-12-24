import assert from "node:assert/strict";
import { test } from "node:test";
import { judge, labels } from "../tools/performance/analyze.ts";
import { calibrate, phone, phoneTime } from "../tools/performance/device.ts";
import { assembly } from "../tools/performance/layers.ts";
import { scenes } from "../tools/performance/scenes.ts";
import {
  causes,
  frames,
  outermost,
  peakLoad,
  samples,
  slices,
  type TraceEvent,
} from "../tools/performance/trace.ts";

const event = (name: string, ts: number, dur?: number, args = {}) =>
  ({
    name,
    ph: dur === undefined ? "I" : "X",
    pid: 1,
    tid: 1,
    ts,
    dur,
    args,
  }) satisfies TraceEvent;

await test("すべての場面の保存データを作れ、ID が重ならない", () => {
  assert.equal(new Set(scenes.map(({ id }) => id)).size, scenes.length);
  for (const { id, seed } of scenes) assert(seed().s.coins > 0, id);
});

await test("CPU は点数が目標に近づくまで減速の倍率を測り直す", async () => {
  // The score falls a little slower than the slowdown.
  const { own, reached, rate } = await calibrate((slowdown) =>
    Promise.resolve(4000 / slowdown ** 0.9),
  );
  assert.equal(own, 4000);
  assert(Math.abs(reached / phone.cpuScore - 1) < 0.04);
  assert(rate > 4 && rate < 5);
});

await test("GPU の時間は、同じ時間がかかった基準の仕事量から端末の時間に直す", () => {
  const curve = [
    { work: 1e8, ms: 1 },
    { work: 4e8, ms: 2 },
    // Noise: more work that seemed to take less time.
    { work: 8e8, ms: 1.5 },
    { work: 2e9, ms: 4 },
  ];
  const one = phoneTime(1, curve);
  assert(one);
  assert.equal(phoneTime(2, curve), one * 4);
  assert.equal(phoneTime(3, curve), one * 12);
  assert.equal(phoneTime(0, curve), 0);
  assert(phoneTime(8, curve)! > one * 20);
  assert.equal(phoneTime(1, []), undefined);
});

await test("処理の時間を最も内側の種類へ分け、範囲の外は数えない", () => {
  const events = [
    event("RunTask", 0, 100),
    event("FunctionCall", 10, 60),
    event("Layout", 20, 30),
    event("Unknown", 25, 5),
    event("Paint", 80, 40),
  ];
  assert.deepEqual(
    slices(events, { from: 15, to: 90 }).map(({ from, to, kind }) => [
      from,
      to,
      kind,
    ]),
    [
      [15, 20, "JavaScript"],
      [20, 25, "レイアウト"],
      [25, 30, "レイアウト"],
      [30, 50, "レイアウト"],
      [50, 70, "JavaScript"],
      [70, 80, "ブラウザの内部処理"],
      [80, 90, "描画の準備"],
    ],
  );
  assert.deepEqual(
    outermost(events).map(({ name }) => name),
    ["RunTask"],
  );
});

await test("処理の原因に、実行していたゲームの関数名を付ける", () => {
  const events: TraceEvent[] = [
    event("Profile", 0, undefined, { data: { startTime: 0 } }),
    event("ProfileChunk", 0, undefined, {
      data: {
        cpuProfile: {
          nodes: [
            { id: 1, callFrame: { functionName: "(root)" } },
            {
              id: 2,
              parent: 1,
              callFrame: {
                functionName: "fit",
                url: "http://127.0.0.1/src/view.ts?t=1",
                lineNumber: 11,
              },
            },
            {
              id: 3,
              parent: 2,
              callFrame: { functionName: "getBoundingClientRect" },
            },
          ],
          samples: [1, 2, 3, 3],
        },
        timeDeltas: [500, 1000, 2000, 1000],
      },
    }),
  ];
  const profile = samples(events, 1);
  assert.deepEqual(
    profile.map(({ at }) => at),
    [500, 1500, 3500, 4500],
  );
  const source = "fit (src/view.ts:12)";
  assert.deepEqual(
    causes(
      [event("FunctionCall", 1000, 5000), event("Layout", 3000, 3000)],
      profile,
      { from: 1000, to: 6000 },
    ),
    [
      ["レイアウト ← " + source, 3],
      [source, 2],
    ],
  );
});

await test("負荷は最も忙しい区間で数え、長い1処理は処理の時間で割る", () => {
  const span = { from: 0, to: 1e6 };
  const even = Array.from({ length: 10 }, (_, i) => ({
    from: i * 1e5,
    ms: 50,
  }));
  assert.equal(peakLoad(even, span, 200), 0.5);
  assert.equal(peakLoad([{ from: 0, ms: 400 }], span, 200), 1);
  assert.equal(peakLoad([], span, 200), 0);
});

await test("遅れた更新と、画面に出なかった更新を分ける", () => {
  const found = frames(
    [
      event("DrawFrame", 1),
      event("DroppedFrame", 2, undefined, { hasPartialUpdate: true }),
      event("DrawFrame", 3),
      event("DroppedFrame", 4, undefined, { hasPartialUpdate: false }),
    ],
    1,
  );
  assert.deepEqual(found, { drawn: [1, 3], late: [2], missing: [4] });
});

await test("合成の塗りは、途中の描画先と効果の分も画面の枚数で数える", () => {
  const quad = (width: number, height: number, more = {}) => ({
    visible_rect_as_target_space_quad: [
      0,
      0,
      width,
      0,
      width,
      height,
      0,
      height,
    ],
    ...more,
  });
  const found = assembly({
    device_viewport_size: { width: 100, height: 200 },
    frame: {
      render_passes: [
        {
          output_rect: [0, 0, 100, 100],
          quad_list: [quad(100, 100)],
          shared_quad_state_list: [{ blend_mode: "DstIn" }],
        },
        {
          output_rect: [0, 0, 100, 200],
          quad_list: [quad(100, 200), quad(100, 100, { filters: [{}] })],
        },
      ],
    },
  });
  assert.deepEqual(found, {
    screens: 2.5,
    passes: 2,
    extra: [["mask 100×100", 0.5]],
  });
  assert.equal(assembly({}), undefined);
});

await test("区間の名前はゲーム数と停止順で付ける", () => {
  assert.deepEqual(
    labels(
      ["load", "bet", "start", "stop", "stop", "judge"].map((action) => ({
        action,
      })),
    ),
    [
      "読み込み後",
      "BET後",
      "1G目 レバー後",
      "1G目 第1停止後",
      "1G目 第2停止後",
      "2G目 レバー（LIVE JUDGE）後",
    ],
  );
});

await test("止まる・コマ落ち・余裕がない・滑らかを数値で分ける", () => {
  const idle = { main: 0.2, compositor: 0.1, display: 0.1, gpu: 0.1 };
  const calm = { missed: 0, longest: 10, load: idle, gpu: undefined };
  const gpu = { typical: 5, high: 20, drawing: 15, place: "" };
  assert.equal(judge(calm).verdict, "smooth");
  assert.equal(judge({ ...calm, longest: 60 }).verdict, "tight");
  assert.equal(judge({ ...calm, missed: 0.2 }).verdict, "drop");
  assert.equal(judge({ ...calm, gpu }).verdict, "drop");
  assert.equal(judge({ ...calm, load: { ...idle, gpu: 1.2 } }).verdict, "drop");
  assert.equal(judge({ ...calm, longest: 150 }).verdict, "stop");
});
