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
import { tapNote } from "../src/engine/attack.ts";
import { totalMeter, sanitizeMeters } from "../src/engine/counters.ts";
import { pointsAt } from "../src/trend.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
const finish = (s) => {
  for (const index of s.spin.nav || [0, 1, 2]) stop(s, index);
};
test("第3停止でレバー時の設定へ集計。途中のデータ引き継ぎとリプレイに対応", () => {
  let s = initial();
  assert(maxBet(s));
  assert.deepEqual(pointsAt(s).at(-1), { value: -3, games: 0, pending: true });
  start(s, "replay", () => 0.4);
  s.setting = 4;
  stop(s, 1);
  stop(s, 0);
  assert.deepEqual(s.meters, {});
  s = readTransfer(writeTransfer({ s })).s;
  stop(s, 2);
  assert.equal(s.meters[1].spent, 3);
  assert.equal(s.meters[1].replay, 1);
  assert.equal(s.meters[4], undefined);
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
test("強制フラグを順番に使用しても設定別の差枚・初当たり・大当たりを二重計上しない", () => {
  let s = initial();
  let seed = 218571;
  const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const queue = Object.keys(flags);
  for (let i = 0; i < 20000; i++) {
    while (s.attack) tapNote(s);
    borrow(s);
    s.setting = 1 + (i % 6);
    assert(start(s, queue.shift() || "", rng));
    finish(s);
    if (i % 1000 === 0) {
      assert.deepEqual(sanitizeMeters(s.meters), s.meters);
      s = readTransfer(writeTransfer({ s })).s;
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
  assert.equal(counts.forced, Object.keys(flags).length);
  const series = pointsAt(s);
  assert.equal(series[0].games, 18000);
  assert.equal(series.at(-1).games, 20000);
  assert.equal(series.at(-1).value, s.coins - 500 - s.loan);
});
test("無効な設定キーと矛盾した集計だけを捨て、遊技の状態は復元", () => {
  const s = initial();
  start(s, "cherry", () => 0.7);
  finish(s);
  const ok = s.meters[1];
  const m = sanitizeMeters({
    1: ok,
    3: { ...ok, spent: -1 },
    4: { ...ok, common: 123 },
    7: ok,
    bad: ok,
  });
  assert.deepEqual(m, { 1: ok });
  start(s, "bell", () => 0.31);
  for (const patch of [
    { setting: 0 },
    { setting: 7 },
    { forced: 1 },
    { betCost: 2 },
  ])
    assert.throws(() =>
      readTransfer(
        writeTransfer({ s: { ...s, spin: { ...s.spin, ...patch } } }),
      ),
    );
});
