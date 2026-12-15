import assert from "node:assert/strict";
import { test } from "node:test";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import { latest, openLive, validSummary } from "../src/engine/results.ts";
import type { LiveSummary } from "../src/engine/types.ts";
import { liveTier, liveShots } from "../src/live-result.ts";
import { payoutSteps } from "../src/reward-steps.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { snapshot } from "./support.ts";

function closing(
  paid: number,
  chain: number,
  upper: boolean,
  personalBest = 120,
) {
  const state = initial();
  Object.assign(state, {
    games: 100,
    totalIn: 300,
    at: 2,
    phase: "st",
    mode: "rush",
    left: 1,
    best: personalBest,
    upper,
    chain,
  });
  openLive(state);
  state.games += 99;
  state.totalIn += 270;
  state.totalOut = state.earned = paid;
  state.best = Math.max(paid, personalBest);
  assert(start(state, "miss", () => 0.98));
  assert(stop(state, 2));
  assert(stop(state, 0));
  const s = readTransfer(writeTransfer(snapshot(state))).s;
  assert(!latest(s));
  assert(stop(s, 1));
  return s;
}

await test("最終ゲームまでの実払出、差枚、ゲーム数と連数を分け、MAX BETと再読み込みでも保つ", () => {
  for (const [tier, upper, chain, paid, net, file] of [
    [0, false, 0, 105, -168, "live-home"],
    [1, false, 3, 1573, 1300, "live-snapshot"],
    [2, true, 8, 1940, 1667, "live-sunrise"],
  ] as const) {
    const s = closing(paid, chain, upper);
    const run = latest(s)!;
    const before = structuredClone(run);
    assert.equal(liveTier(run), tier);
    assert.equal(liveShots[tier].file, file);
    assert.equal(run.paid, paid);
    assert.equal(run.net, net);
    assert.equal(run.games, 100);
    assert.equal(run.chain, chain);
    assert.equal(run.best, paid > 120);
    assert(maxBet(s));
    const again = readTransfer(writeTransfer(snapshot(s))).s;
    assert.deepEqual(latest(again), before);
    assert(start(again, "miss", () => 0.98));
    assert.equal(latest(again), null);
  }
});

await test("差枚0・自己記録と同点・旧セーブを履歴に保持する", () => {
  const run = latest(closing(273, 1, false))!;
  assert.equal(run.net, 0);
  assert.equal(run.best, true);
  const tie = latest(closing(273, 1, false, 273))!;
  assert.equal(tie.best, false);
  const older: LiveSummary = { ...tie, games: null, net: null };
  assert(validSummary(older));
  assert.equal(liveTier(older), 1);
  assert.equal(older.paid, tie.paid);
});

await test("連数のない上位ライブでも専用の絵を使い、払出の桁を省略しない", () => {
  const run = latest(closing(0, 0, true))!;
  assert.equal(liveTier(run), 2);
  assert.equal(payoutSteps(run.paid).text, "0");
  const paid = Number.MAX_SAFE_INTEGER;
  assert(validSummary({ ...run, paid }));
  assert.equal(payoutSteps(paid).digits.join(""), paid.toLocaleString("ja-JP"));
});
