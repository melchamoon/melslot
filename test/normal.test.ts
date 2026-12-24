import { malformed, snapshot } from "./support.ts";
import type { GameState, Flag } from "../src/engine/types.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { initial, start, stop, borrow } from "../src/engine/game.ts";
import { boostDuration, nextCeiling } from "../src/engine/normal.ts";
import { strips, wrap } from "../src/engine/reels.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";

function end(s: GameState) {
  const roll = s.spin;
  assert(roll);
  for (const i of roll.nav || [0, 2, 1]) assert(stop(s, i));
  return roll;
}
function spin(s: GameState, flag: Flag | "", rate = 0.99) {
  borrow(s);
  assert(start(s, flag, () => rate));
  return end(s);
}
await test("通常時の保証ゲーム数と変換。高確中の弱レアは62.5%で練習、練習中は色で抽選", () => {
  assert.deepEqual(
    [0, 0.25, 0.6, 0.8, 0.92].map(boostDuration),
    [16, 20, 24, 28, 32],
  );
  const s = initial();
  s.since = 300;
  spin(s, "miss");
  assert.equal(s.boost, 32);
  spin(s, "cherry", 0.625);
  assert.equal(s.verdict, null);
  assert(!s.cue);
  assert.equal(s.boost, 32);
  spin(s, "chance", 0.624);
  assert.equal(s.verdict, null);
  assert.equal(s.cue!.left, 8);
  const t = readTransfer(writeTransfer(snapshot(s))).s;
  assert.equal(t.cue!.prize, "");
  spin(t, "strong", 0.39);
  assert.equal(t.cue!.prize, "");
  for (let i = 0; i < 15; i++) spin(t, "miss");
  assert.equal(t.cue?.left, 3);
  for (let i = 0; i < 3; i++) spin(t, "miss");
  assert.equal(t.mode, "normal");
  const u = readTransfer(writeTransfer(snapshot(s))).s;
  spin(u, "strong", 0.2);
  assert.equal(u.verdict, null);
  assert.equal(u.cue!.prize, "cz");
  assert.equal(u.cue?.course?.marks[0], 3);
  assert.equal(u.cue?.course?.route, "skip");
  for (let i = 0; i < 15; i++) spin(u, "miss");
  assert.equal(u.cue?.left, 3);
  for (let i = 0; i < 3; i++) spin(u, "miss");
  assert.equal(u.mode, "cz");
  assert.equal(u.boost, 0);
});
await test("短縮天井は設定とAT終了条件から選択し、最終GのCZ中も有効", () => {
  for (const setting of [1, 2, 3, 4, 5, 6] as const) {
    const bins = new Map();
    for (let n = 0; n < 1000; n++) {
      const g = nextCeiling(setting, (n + 0.5) / 1000);
      bins.set(g, (bins.get(g) || 0) + 1);
    }
    assert.equal(bins.get(750), 74);
    assert.equal(bins.get(850), [883, 879, 867, 832, 798, 766][setting - 1]);
    assert.equal(bins.size, 5);
  }
  const s = initial();
  spin(s, "at");
  for (let n = 0; n < 8; n++) spin(s, "bell");
  for (let n = 0; n < 20; n++) spin(s, "miss");
  assert.equal(s.ceiling, 600);
  s.since = 598;
  spin(s, "cz");
  spin(s, "miss");
  assert.equal(s.left, 8);
  assert.equal(s.since, 600);
  spin(s, "miss");
  assert.equal(s.mode, "bonus");
  assert.equal(s.since, 0);
  spin(s, "extra");
  for (let n = 0; n < 10; n++) spin(s, "miss");
  assert.equal(s.ceiling, 250);
  assert.equal(s.mode, "normal");
  s.since = 246;
  spin(s, "replay");
  assert(s.replay);
  for (let n = 0; n < 2; n++) spin(s, "miss");
  assert.equal(s.mode, "normal");
  assert.equal(s.since, 249);
  spin(s, "replay");
  assert.equal(s.mode, "bonus");
  assert(s.replay);
});
await test("上位後は101Gの公園から練習・セッションまで引き戻し有効。失敗時は通常に戻る", () => {
  for (const win of [true, false]) {
    const s: GameState = {
      ...initial(),
      mode: "rush",
      phase: "st",
      left: 1,
      upper: true,
    };
    spin(s, "miss");
    assert(s.returning);
    s.since = 99;
    spin(s, "miss", 0.09);
    assert.equal(s.since, 100);
    assert.equal(s.cue?.left, undefined);
    assert(s.returning);
    for (let i = 0; i < 16; i++) {
      spin(s, "miss", 0.09);
      assert.equal(s.park?.left, 15 - i);
      assert(s.returning);
    }
    assert.equal(s.cue?.course?.target, 8);
    assert.equal(s.cue?.prize, "");
    // An eligible red lamp still wins at a low draw.
    spin(s, "strong", 0.09);
    for (let i = 0; i < 10; i++) spin(s, "miss");
    assert.equal(s.mode, "cz");
    spin(s, "miss");
    for (let i = 0; i < 7; i++) spin(s, "miss");
    spin(s, win ? "strong" : "miss");
    for (let i = 0; i < (win ? 3 : 1); i++) spin(s, "miss");
    assert.equal(s.upper, win);
    assert.equal(s.returning, false);
    assert.equal(s.mode, win ? "bonus" : "normal");
  }
});
await test("6通りの押し順・全20コマで共通ベルを右下がりに引き込み、ハズレと押し順ベルで再現しない", () => {
  const slope = (s: GameState) =>
    s.positions.every((p, i) => strips[i][wrap(p + i - 1)] === 1);
  for (const order of ["012", "021", "102", "120", "201", "210"]) {
    for (let n = 0; n < 20; n++) {
      const s = initial();
      for (const role of ["common", "miss", "bell", "miss"] as const) {
        start(s, role, () => 0.98);
        for (const i of order) stop(s, Number(i), (n * 750) / 20);
        assert.equal(slope(s), role === "common");
        assert.equal(s.common, role === "common");
        assert.equal(
          slope(s) || role !== "bell" ? s.pay : 0,
          slope(s) ? 15 : 0,
        );
      }
    }
  }
});
await test("高確・内部色の壊れた引き継ぎデータを拒否", () => {
  const s = initial();
  start(s, "at");
  for (const patch of [
    { ceiling: 1 },
    { boost: 36 },
    { spin: { ...s.spin, signal: { kind: "extra" } } },
    { spin: { ...s.spin, common: true } },
  ]) {
    assert.throws(() => readTransfer(malformed({ s: { ...s, ...patch } })));
  }
});
