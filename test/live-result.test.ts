import assert from "node:assert/strict";
import { test } from "node:test";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import { latest, openLive, validSummary } from "../src/engine/results.ts";
import type { LiveSummary } from "../src/engine/types.ts";
import { liveResult, liveShots } from "../src/live-result.ts";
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
    [0, false, 0, 105, "-168", "live-home"],
    [1, false, 3, 1573, "+1,300", "live-snapshot"],
    [2, true, 8, 1940, "+1,667", "live-sunrise"],
  ] as const) {
    const s = closing(paid, chain, upper);
    const run = latest(s)!;
    const before = structuredClone(run);
    const card = liveResult(run, s.at);
    assert.equal(card.tier, tier);
    assert.equal(liveShots[card.tier].file, file);
    assert.equal(card.digits.join(""), paid.toLocaleString("ja-JP"));
    assert.equal(card.net, net);
    assert.equal(card.duration, "100 G");
    assert.equal(card.combo, chain ? chain + " 連" : "初回のみ");
    assert.equal(card.record, paid > 120);
    assert.equal(card.wide, false);
    assert.deepEqual(run, before);
    assert(maxBet(s));
    const again = readTransfer(writeTransfer(snapshot(s))).s;
    assert.deepEqual(liveResult(latest(again)!, again.at), card);
    assert(start(again, "miss", () => 0.98));
    assert.equal(latest(again), null);
  }
});

await test("旧セーブの不足項目は空にして差枚0と区別し、初回、同点、未更新でNEW BESTを付けない", () => {
  const run = latest(closing(273, 1, false))!;
  assert.equal(liveResult(run, 2).net, "0");
  assert.equal(liveResult(run, 1).record, false);
  assert.equal(liveResult(run, 2).record, true);
  const tie = latest(closing(273, 1, false, 273))!;
  assert.equal(liveResult(tie, 2).record, false);
  const older: LiveSummary = { ...tie, games: null, net: null };
  assert(validSummary(older));
  assert.equal(liveResult(older, 2).duration, "");
  assert.equal(liveResult(older, 2).net, "");
  assert.equal(liveResult(older, 2).combo, "1 連");
});

await test("連数のない上位の記録にも専用の絵を使う。大きな桁は省略せず別の行に移す", () => {
  const run = latest(closing(0, 0, true))!;
  assert.equal(liveResult(run, 2).tier, 2);
  assert.equal(liveResult(run, 2).text, "0");
  const paid = Number.MAX_SAFE_INTEGER;
  for (const field of ["paid", "chain", "games", "net"] as const) {
    const large = { ...run, [field]: paid };
    assert(validSummary(large));
    const card = liveResult(large, 2);
    assert.equal(card.wide, true);
    assert.equal(card.digits.join(""), large.paid.toLocaleString("ja-JP"));
  }
});
