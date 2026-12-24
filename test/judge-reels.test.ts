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
import { decideJudge, openJudge } from "../src/engine/live-judge.ts";
import { buttonAction } from "../src/controls.ts";
import { reelFlashDuration } from "../src/guide-timing.ts";
import {
  leverAccent,
  reverseMoves,
  sevenClock,
  sevenHold,
  sevenLanding,
  sevenMoves,
} from "../src/reveal-timing.ts";

const patterns = [
  ["bonus", [[0], [0], [0]], 0, 1500],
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

// Infer speed from the actual CSS offsets, in cells per millisecond.
// A zero-length lap seam can jump back exactly one complete strip only.
function compareCruise(
  plan: ReturnType<typeof sevenMoves>[number],
  old: number,
  oldDuration: number,
  previous: number,
) {
  const { cells, travel, duration, frames } = plan;
  const required = Math.max(
    (2.25 * stopCount * duration) / 1000,
    (previous * duration) / oldDuration,
  );
  assert(travel >= required && travel < required + stopCount);
  assert(duration >= 1500);
  assert(travel * 1000 >= 2.25 * stopCount * duration);
  const cell = (transform: string) =>
    (-3 * parseFloat(transform.slice(11))) / 100;
  let seams = 0;
  let cruise = 0;
  for (const [i, end] of frames.entries()) {
    const prior = frames[i - 1];
    if (!prior) continue;
    const priorCell = cell(prior.transform);
    const finish = cell(end.transform);
    assert(end.offset >= prior.offset);
    assert(finish >= 0 && finish < cells + 1);
    if (end.offset === prior.offset) {
      assert.equal(priorCell, stopCount);
      assert(finish === 0);
      seams++;
      continue;
    }
    if (prior.easing === "ease-out") {
      assert.equal(i, frames.length - 1);
      assert(priorCell > finish && priorCell - finish < 0.1);
      continue;
    }
    assert(finish > priorCell);
    if (prior.easing !== "linear") continue;
    const speed = (finish - priorCell) / (end.offset - prior.offset) / duration;
    if (cruise) assert(Math.abs(speed - cruise) < 1e-8);
    else cruise = speed;
  }
  assert.equal(seams * stopCount + cells, travel);
  assert(cruise + 1e-8 >= (1.5 * old) / oldDuration);
  // Enter/exit speed of the quadratic ramps is the neighbouring cruise.
  const ramp = frames[1];
  assert(
    Math.abs((2 * cell(ramp.transform)) / ramp.offset / duration - cruise) <
      1e-8,
  );
  const brake = frames.findIndex(
    (f) => f.easing.startsWith("cubic-bezier") && f.offset > 0,
  );
  const a = frames[brake];
  const b = frames[brake + 1];
  assert(
    Math.abs(
      (2 * (cell(b.transform) - cell(a.transform))) /
        (b.offset - a.offset) /
        duration -
        cruise,
    ) < 1e-8,
  );
}

await test("逆回転は各20始点・両停止順で1.50秒以上、平均2.25回転/秒以上。巡航と1周の継ぎ目に減速なし", () => {
  assert.equal(period, 750);
  for (let origin = 0; origin < stopCount; origin++) {
    const from = [origin, origin, origin];
    for (const right of [origin, wrap(origin + 1)]) {
      const origins = [origin, origin, right];
      for (const cue of ["session", "bonus", "chance"] as const)
        for (const [i, plan] of reverseMoves(origins, cue).entries()) {
          const d = revealDistance(origins[i], plan.end);
          const baseline =
            cue === "bonus"
              ? ((d + 20) * 0.805) / 0.69
              : ((d + 0.048) * (1 + 0.94 - 0.07)) / (1 + 0.64 - 0.25) / 0.9;
          compareCruise(
            plan,
            baseline,
            cue === "bonus" ? 2000 : plan.duration - 680,
            d + (cue === "bonus" ? 40 : 20),
          );
          assert.equal(wrap(origins[i] + plan.travel), plan.end);
        }
    }
    for (const [kind, laps] of [
      ["bonus", 1],
      ["double", 2],
      ["blue", 12],
    ] as const)
      for (const plan of sevenMoves(from, kind)) {
        const previous = revealDistance(origin, plan.end) + laps * 20;
        compareCruise(
          plan,
          previous + 16,
          kind === "bonus" ? 1300 : plan.duration,
          previous + Math.round(previous / 40) * 20,
        );
        assert.equal(wrap(origin + plan.travel), plan.end);
      }
  }
});

await test("逆回転中と着地後の非表示は時間に含めず、結果と解放は一度ずつ", (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  for (const [kind, , , landing] of patterns) {
    const steps: number[] = [];
    const clock = sevenClock(
      Date.now(),
      kind,
      () => steps.push(1),
      () => steps.push(2),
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
  assert.equal(sevenHold, reelFlashDuration);
  assert.equal(sevenHold, 2500);
  assert.equal(sevenLanding.blue, 3250);
});

await test("LIVE JUDGEは残り50Gでも開演音なし。メダル0枚・手動BETでも開始と7揃いのレバーは1回ずつ", () => {
  const s = initial();
  s.coins = 6;
  const action = (reveal = false) => buttonAction(s, { reveal, movie: false });
  for (const [flag, accent] of [
    ["judge", undefined],
    ["miss", "jackpot"],
  ] as const) {
    assert.equal(action(), "start");
    assert(maxBet(s));
    assert.equal(action(), "start");
    assert(start(s, flag, () => 0.95));
    assert.equal(leverAccent(s), accent);
    for (const i of [2, 1, 0]) assert(stop(s, i));
  }
  assert.equal(action(), "open");
  assert(!maxBet(s));
  assert(openJudge(s));
  assert.equal(leverAccent(s), undefined);
  assert.equal(s.left, 50);
  assert.equal(action(), "judge");
  assert(!maxBet(s));
  assert(decideJudge(s, () => 0.95));
  assert.equal(action(true), "wait");
  assert(!decideJudge(s, () => assert.fail("二重抽選")));
  assert.equal(action(), "credit");
  assert.deepEqual([s.games, s.totalIn, s.coins], [2, 6, 0]);
});

await test("7着地のタイマーが遅れても点灯は25周期。別の保存に切り替えたら解放も点灯も再開しない", (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  for (const [kind, , , landing] of patterns) {
    const events: string[] = [];
    const startClock = () =>
      sevenClock(
        Date.now(),
        kind,
        () => events.push("land"),
        () => events.push("unlock"),
        Date.now,
      );
    startClock();
    t.mock.timers.tick(landing + 135);
    t.mock.timers.tick(2499);
    assert.deepEqual(events, ["land"]);
    t.mock.timers.tick(1);
    assert.deepEqual(events, ["land", "unlock"]);
    for (const landed of [false, true]) {
      events.length = 0;
      const clock = startClock();
      t.mock.timers.tick(landed ? landing + 120 : landing - 1);
      clock.pause(true);
      clock.cancel();
      clock.pause(false);
      t.mock.timers.tick(10000);
      assert.deepEqual(events, landed ? ["land"] : []);
    }
  }
});
