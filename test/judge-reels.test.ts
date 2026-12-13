import assert from "node:assert/strict";
import test from "node:test";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import {
  rows,
  revealDistance,
  symbolAt,
  winningRows,
  wrap,
  sevenPositions,
  stopCount,
  period,
} from "../src/engine/reels.ts";
import { decideJudge } from "../src/engine/live-judge.ts";
import { buttonAction } from "../src/controls.ts";
import { reelClock } from "../src/guide-timing.ts";
import {
  leverAccent,
  reverseMoves,
  sevenHold,
  sevenLanding,
  sevenMoves,
} from "../src/reveal-timing.ts";

const patterns = [
  ["bonus", [[0], [0], [0]], 0, 1300],
  ["double", [[-1, 1], [0], [-1, 1]], 0, 1650],
  ["blue", [[0], [0], [0]], 3, 3250],
] as const;
for (const [kind, shape, face, duration] of patterns) {
  await test(
    kind +
      "は20通りの開始位置から同時に実配列の7へ逆回転。青は通常の4.5倍速以上",
    () => {
      const target = sevenPositions(kind);
      for (let i = 0; i < target.length; i++) {
        const sevens = rows.filter(
          (row) => symbolAt(i, target[i], row) === face,
        );
        assert.deepEqual(sevens, shape[i]);
        assert.deepEqual(winningRows(kind, false, i), sevens);
      }
      for (let from = 0; from < stopCount; from++) {
        for (const [i, plan] of sevenMoves(
          [from, from, from],
          kind,
        ).entries()) {
          assert.equal(plan.duration, duration);
          assert.equal(plan.end, target[i]);
          assert.equal(wrap(from + plan.travel), target[i]);
          assert(plan.cells >= stopCount && plan.cells < stopCount * 2);
          assert(plan.travel >= 2 * stopCount);
          if (kind === "blue")
            assert(plan.travel / duration >= (4.5 * stopCount) / period);
          const { frames } = plan;
          assert.equal(frames[0].offset, 0);
          assert.equal(frames.at(-1)?.offset, 1);
          let wraps = 0;
          for (const [n, frame] of frames.entries()) {
            if (!n) continue;
            const before = frames[n - 1];
            assert(frame.offset >= before.offset);
            if (before.offset !== frame.offset) continue;
            // At the same timestamp, only an exactly equal 20-cell window
            // can replace the moving strip without a visible rewind.
            assert.equal(
              before.transform,
              "translateY(" + (-100 * stopCount) / 3 + "%)",
            );
            assert.equal(frame.transform, "translateY(0%)");
            wraps++;
          }
          assert.equal(wraps * stopCount + plan.cells, plan.travel);
        }
      }
    },
  );
}

// Infer speed from the rendered keyframes and their offsets. Ignore the
// zero-time lap seam and both acceleration phases, but test every linear run.
function compareCruise(
  plan: ReturnType<typeof sevenMoves>[number],
  old: number,
) {
  let count = 0;
  const cell = (transform: string) =>
    (-3 * parseFloat(transform.slice(11))) / 100;
  for (const [i, end] of plan.frames.entries()) {
    const prior = plan.frames[i - 1];
    if (!prior || prior.offset === end.offset || prior.easing !== "linear")
      continue;
    const speed =
      (cell(end.transform) - cell(prior.transform)) /
      (end.offset - prior.offset);
    assert(Math.abs(speed / old - 1.5) < 1e-8);
    count++;
  }
  assert(count > 0);
}

await test("全20始点の逆回転だけを従来の1.5倍にし、近い図柄も遠い図柄も合図まで走り切る", () => {
  assert.equal(period, 750);
  for (let origin = 0; origin < stopCount; origin++) {
    const from = [origin, origin, origin];
    for (const cue of ["session", "bonus", "chance"] as const)
      for (const plan of reverseMoves(from, cue)) {
        const d = revealDistance(origin, plan.end);
        // Midpoint slope of the original session curve and the original
        // bonus run between 12% and 81% of its two-second rise.
        const baseline =
          cue === "bonus"
            ? ((d + 20) * 0.805) / 0.69
            : ((d + 0.048) * (1 + 0.94 - 0.07)) / (1 + 0.64 - 0.25) / 0.9;
        compareCruise(plan, baseline);
        assert.equal(wrap(origin + plan.travel), plan.end);
        assert.equal(plan.travel - d, cue === "bonus" ? 40 : 20);
      }
    for (const [kind, laps] of [
      ["bonus", 1],
      ["double", 2],
      ["blue", 12],
    ] as const)
      for (const plan of sevenMoves(from, kind)) {
        const previous = revealDistance(origin, plan.end) + laps * 20;
        compareCruise(plan, previous + 16);
        assert(plan.travel > previous);
        assert.equal(wrap(origin + plan.travel), plan.end);
      }
  }
});

await test("逆回転中と着地後の非表示は時間に含めず、結果と解放は一度ずつ", (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  for (const [, , , landing] of patterns) {
    const steps: number[] = [];
    const clock = reelClock(
      Date.now(),
      [
        [landing, () => steps.push(1)],
        [landing + sevenHold, () => steps.push(2)],
      ],
      Date.now,
    );
    for (const [delay, done] of [
      [landing, 0],
      [sevenHold, 1],
    ]) {
      t.mock.timers.tick(delay - 1);
      clock.pause(true);
      t.mock.timers.tick(9000);
      assert.equal(steps.length, done);
      clock.pause(false);
      clock.pause(false);
      t.mock.timers.tick(1);
      assert.equal(steps.length, done + 1);
    }
    t.mock.timers.tick(10000);
    assert.deepEqual(steps, [1, 2]);
  }
  assert.equal(sevenHold, 620);
  assert.equal(sevenLanding.blue, 3250);
});

await test("LIVE JUDGEは残り50Gでも再突入音なし。メダル0枚・手動BETでも7揃いまで判明レバーは1回だけ", () => {
  const s = initial();
  s.coins = 9;
  s.manualBet = true;
  const action = (reveal = false) =>
    buttonAction(s, { reveal, auto: false, movie: false });
  for (const [flag, accent] of [
    ["judge", undefined],
    ["miss", "jackpot"],
    ["miss", undefined],
  ] as const) {
    assert.equal(action(), "bet");
    assert(maxBet(s));
    assert.equal(action(), "lever");
    assert(start(s, flag, () => 0.95));
    assert.equal(leverAccent(s), accent);
    for (const i of [2, 1, 0]) assert(stop(s, i));
  }
  assert.equal(s.left, 50);
  assert.equal(action(), "judge");
  assert(!maxBet(s));
  assert(decideJudge(s, () => 0.95));
  assert.equal(action(true), "wait");
  assert(!decideJudge(s, () => assert.fail("二重抽選")));
  assert.equal(action(), "credit");
  assert.deepEqual([s.games, s.totalIn, s.coins], [3, 9, 0]);
});
