import { decideJudge } from "../src/engine/live-judge.ts";
import { malformed, snapshot } from "./support.ts";
import { isFlag } from "../src/engine/rules.ts";
import type { GameState } from "../src/engine/types.ts";
import test from "node:test";
import assert from "node:assert/strict";
import {
  flags,
  initial,
  maxBet,
  start,
  stop,
  borrow,
} from "../src/engine/game.ts";
import { totalMeter, sanitizeMeters } from "../src/engine/counters.ts";
import { pointsAt } from "../src/trend.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
const finish = (s: GameState) => {
  for (const index of s.spin!.nav || [0, 1, 2]) stop(s, index);
};
await test("第3停止でレバー時の設定へ集計。途中のデータ引き継ぎとリプレイに対応", () => {
  let s = initial();
  assert(maxBet(s));
  assert.deepEqual(pointsAt(s).at(-1), { value: -3, games: 0, pending: true });
  start(s, "replay", () => 0.4);
  s.setting = 4;
  stop(s, 1);
  stop(s, 0);
  assert.deepEqual(s.meters, {});
  s = readTransfer(writeTransfer(snapshot(s))).s;
  stop(s, 2);
  assert.equal(s.meters[1].spent, 3);
  assert.equal(s.meters[1].replay, 1);
  assert(!Object.hasOwn(s.meters, 4));
  start(s, "common", () => 0.4);
  finish(s);
  assert.equal(s.meters[4].common, 1);
  assert.equal(s.meters[4].bell, 1);
  assert.equal(s.meters[4].spent, 0);
  const result = totalMeter(s.meters);
  assert.equal(result.games, 2);
  assert.equal(result.paid - result.spent, 12);
  assert.equal(result.forced, 2);
});
await test("強制フラグを順番に使用しても設定別の差枚・初当たり・大当たりを二重計上しない", () => {
  let s = initial();
  let seed = 218571;
  const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const queue = Object.keys(flags).filter(isFlag);
  for (let i = 0; i < 20000; i++) {
    if (s.judge?.step === "ready") assert(decideJudge(s, rng));
    borrow(s);
    s.setting = ([1, 2, 3, 4, 5, 6] as const)[i % 6];
    // A reserved game can defer the next award, including the finale spin.
    assert(start(s, queue[0] ?? "", rng));
    if (s.spin?.forced) queue.shift();
    finish(s);
    if (i % 1000 === 0) {
      assert.deepEqual(sanitizeMeters(s.meters), s.meters);
      s = readTransfer(writeTransfer(snapshot(s))).s;
    }
  }
  const counts = totalMeter(s.meters);
  assert.equal(counts.games, s.games);
  assert.equal(counts.at, s.at);
  assert.equal(counts.cz, s.cz);
  assert.equal(counts.hits, s.hits);
  assert.equal(counts.paid, s.totalOut);
  assert.equal(counts.spent, s.totalIn);
  assert.equal(counts.mistakes, 0);
  assert.equal(counts.forced, Object.keys(flags).filter(isFlag).length);
  const series = pointsAt(s);
  assert.equal(series[0].games, 18000);
  assert.equal(series.at(-1)?.games, 20000);
  assert.equal(series.at(-1)?.value, s.coins - 500 - s.loan);
});
await test("無効な設定キーと矛盾した集計だけを捨て、遊技の状態は復元", () => {
  const s = initial();
  start(s, "cherry", () => 0.7);
  finish(s);
  const ok = s.meters[1];
  const raw = {
    1: ok,
    3: { ...ok, spent: -1 },
    4: { ...ok, common: 123 },
    0: ok,
    7: ok,
    8: ok,
    bad: ok,
  };
  const m = sanitizeMeters(raw);
  assert.deepEqual(m, { 0: ok, 1: ok, 7: ok });
  start(s, "bell", () => 0.31);
  for (const patch of [
    { setting: -1 },
    { setting: 8 },
    { forced: 1 },
    { betCost: 2 },
  ])
    assert.throws(() =>
      readTransfer(malformed({ s: { ...s, spin: { ...s.spin, ...patch } } })),
    );
});

await test("直行ボーナス廃止前の本番のメーターは、空の7揃いの回数を落として残す", () => {
  const s = initial();
  for (const flag of ["bell", "miss"] as const) {
    assert(start(s, flag, () => 0.98));
    finish(s);
  }
  const current = s.meters[1];
  assert(current);
  // Production never drew a seven role, so these counters stayed at zero.
  const old = { ...current, seven: 0, episode: 0, premium: 0 };
  assert.deepEqual(sanitizeMeters({ 1: old }), { 1: current });
});
