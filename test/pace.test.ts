import assert from "node:assert/strict";
import { test } from "node:test";
import { createLadder, pace } from "../src/pace.ts";
import type { Quality } from "../src/picture-quality.ts";

const step = 1000 / 60;

/** A phone that shows a picture at every refresh, once the last one is done. */
function phone({
  quality = () => "auto",
  sharp = () => 1,
}: { quality?: () => Quality; sharp?: () => number } = {}) {
  let now = 0;
  let free = 0;
  let open = 0;
  let timers: { at: number; look: () => void }[] = [];
  const due = new WeakMap<object, number>();
  const ladder = createLadder(quality);
  const clock = pace(
    {
      SIGNALED: 0x9119,
      SYNC_GPU_COMMANDS_COMPLETE: 0x9117,
      SYNC_STATUS: 0x9114,
      getSyncParameter: (sync) =>
        now >= (due.get(sync) ?? 0) ? 0x9119 : 0x9118,
      fenceSync() {
        open++;
        const sync = {};
        due.set(sync, free);
        return sync;
      },
      deleteSync: () => open--,
      flush: () => undefined,
    },
    {
      ...{ ladder, quality, sharp, scales: [1, 0.8, 0.64, 0.5] },
      clock: () => now,
      wait: (look) => void timers.push({ at: now + 4, look }),
    },
  );
  function until(end: number) {
    for (;;) {
      const [next] = timers.toSorted((a, b) => a.at - b.at);
      if (!next || next.at > end) break;
      timers = timers.filter((one) => one !== next);
      now = Math.max(now, next.at);
      next.look();
    }
    now = Math.max(now, end);
  }
  /** Every scale and when it began, since the start. */
  const scales: [at: number, scale: number][] = [[0, 1]];
  return {
    ...{ clock, ladder, scales },
    get now() {
      return now;
    },
    open: () => open,
    /**
     * Draws for so many seconds. A picture takes that many milliseconds at full
     * size, and the page keeps itself busy after each of them.
     */
    play: (
      seconds: number,
      takes: number | ((now: number, scale: number) => number),
      { refresh = step, page = 0 } = {},
    ) => {
      for (let i = Math.round((seconds * 1000) / refresh); i > 0; i--) {
        if (!clock.busy()) {
          const { scale } = clock;
          free =
            Math.max(now, free) +
            (typeof takes === "number" ? takes : takes(now, scale));
          clock.sent();
          if (scales[scales.length - 1][1] !== scale) scales.push([now, scale]);
        }
        const next = now + refresh;
        // Nothing else runs meanwhile, not even a timer.
        now += page;
        until(next);
      }
    },
    rest: (seconds: number) => until(now + seconds * 1000),
  };
}
const turns = (scales: readonly [number, number][]) =>
  scales
    .slice(1)
    .map(([, scale], i) => Math.sign(scale - scales[i][1]))
    .filter((way, i, all) => i && way !== all[i - 1]).length;

await test("描画が追いつかない端末では解像度を下げ、半分までで止める", () => {
  const { clock, ladder, play, open } = phone();
  play(1, 5);
  assert.equal(clock.scale, 1);
  play(0.06, 40);
  // Late pictures of an earlier title no longer count.
  ladder.begin();
  play(0.06, 40);
  assert.equal(clock.scale, 1);
  play(0.1, 40);
  assert.equal(clock.scale, 0.8);
  ladder.begin();
  assert.equal(clock.scale, 0.8);
  play(2, 40);
  assert.equal(clock.scale, 0.5);
  play(0.5, 5);
  assert.equal(open(), 0);
});

await test("一時的な負荷が消えると、30秒以内に1段ずつ100%まで戻す", () => {
  const one = phone();
  one.play(5, 40);
  assert.equal(one.clock.scale, 0.5);
  const gone = one.now;
  one.play(30, 5);
  assert.deepEqual(
    one.scales.slice(-3).map(([, scale]) => scale),
    [0.64, 0.8, 1],
  );
  const back = one.scales.slice(-3).map(([at]) => at - gone);
  assert.ok(back[0] > 19000 && back[2] < 25000, back.join(", "));
});

await test("見出しが出ていない時間も、負荷が消えてからの時間に数える", () => {
  const { clock, play, rest } = phone();
  play(5, 40);
  rest(25);
  assert.equal(clock.scale, 0.5);
  play(2, 5);
  assert.equal(clock.scale, 1);
});

await test("ときどき1コマだけ遅れても、下げたままにも下げ続けもしない", () => {
  const { clock, play } = phone();
  const hiccups = (seconds: number) =>
    play(seconds, (now) => (now % 3000 < step ? 40 : 5));
  hiccups(60);
  assert.equal(clock.scale, 1);
  play(2, 40);
  hiccups(30);
  assert.equal(clock.scale, 1);
});

for (const [every, lasts] of [
  [20, 6],
  [30, 4],
  [45, 5],
  [70, 6],
])
  await test(`${every}秒ごとに${lasts}秒の負荷がかかっても、反転は1分に2回まで`, () => {
    const { play, scales } = phone();
    const minutes = 10;
    play(minutes * 60, (now, scale) => {
      const busy = now % (every * 1000) < lasts * 1000;
      return 12 * scale ** 2 * (busy ? 3 : 1);
    });
    assert.ok(turns(scales) <= minutes * 2, turns(scales) + "回");
    for (const [at] of scales) {
      const minute = scales.filter(([one]) => one >= at && one < at + 60000);
      assert.ok(turns(minute) <= 2, `${at / 1000}秒から`);
    }
  });

await test("ずっと遅い端末では間に合う解像度に落ち着き、試すのは1分に1回まで", () => {
  const { clock, play, scales } = phone();
  let late = 0;
  play(600, (_, scale) => {
    // Only the two smaller pictures are ready for the next refresh.
    const takes = 21 * scale;
    if (takes > 14) late++;
    return takes;
  });
  assert.equal(clock.scale, 0.64);
  const tries = scales.filter(([, scale], i) => i && scale > scales[i - 1][1]);
  assert.ok(tries.length >= 8 && tries.length <= 10, tries.length + "回");
  assert.ok(late < 60, late + "コマ");
});

await test("省電力で毎秒30回しか描けなくても、GPU に余裕があれば下げない", () => {
  const { clock, play } = phone();
  play(60, 8, { refresh: step * 2 });
  assert.equal(clock.scale, 1);
});

await test("画面の処理が遅く確認が遅れても、GPU が遅ければ下げる", () => {
  const slow = phone();
  slow.play(2, 80, { refresh: step * 6, page: 60 });
  assert.equal(slow.clock.scale, 0.5);
  // A page that looks too late cannot tell, so it leaves the picture alone.
  const unsure = phone();
  unsure.play(30, 5, { refresh: step * 6, page: 60 });
  assert.equal(unsure.clock.scale, 1);
});

await test("高画質モードは見分けられない画素だけを減らし、軽量モードは変えない", () => {
  let quality: Quality = "auto";
  let sharp = 1;
  const { clock, play, rest } = phone({
    quality: () => quality,
    sharp: () => sharp,
  });
  for (const [fixed, limit, slow, fast] of [
    // The screen has no pixels to spare.
    ["high", 1, 1, 1],
    ["high", 0.9, 0.9, 1],
    ["high", 0.7, 0.8, 1],
    ["light", 0.7, 0.5, 0.5],
  ] as const) {
    quality = fixed;
    sharp = limit;
    play(5, 40);
    assert.equal(clock.scale, slow);
    rest(60);
    play(5, 5);
    assert.equal(clock.scale, fast);
  }
  // Neither mode leaves a trace on the automatic choice.
  quality = "auto";
  assert.equal(clock.scale, 1);
  play(0.2, 40);
  assert.equal(clock.scale, 0.8);
});

await test("描画の完了を返さない端末でも250ミリ秒で次のコマへ進む", () => {
  const { clock, play, rest, open } = phone();
  play(0.01, Infinity);
  rest(0.23);
  assert.equal(clock.busy(), true);
  rest(0.02);
  assert.equal(clock.busy(), false);
  assert.equal(open(), 0);
});
