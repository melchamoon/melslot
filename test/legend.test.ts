import { finishDriveJudge, malformed, snapshot } from "./support.ts";
import type { GameState, Flag } from "../src/engine/types.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { initial, start, stop, borrow, maxBet } from "../src/engine/game.ts";
import { decideJudge } from "../src/engine/live-judge.ts";
import { triggerRates } from "../src/engine/draw-role.ts";
import { extraNote, legendNote, currentLegend } from "../src/engine/legend.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
function round(s: GameState, role: Flag | "", r = 0.21) {
  borrow(s);
  assert(start(s, role, () => r));
  for (const n of s.spin!.nav || [1, 0, 2]) assert(stop(s, n));
}
await test("7Gの上乗せを第3停止で反映、払い出しと別々に集計。セーブも復元", () => {
  let s = initial();
  round(s, "legend");
  assert.equal(s.lastClip, "legend");
  assert(s.upper);
  assert.equal(s.hits, 1);
  assert.equal(s.at, 1);
  assert.equal(s.left, 7);
  assert.equal(s.legends, 1);
  round(s, "miss");
  assert.equal(s.left, 7);
  assert.equal(s.legend!.total, 0);
  finishDriveJudge(s);
  for (const [flag, min, left] of [
    ["miss", 50, 6],
    ["replay", 100, 5],
    ["chance", 200, 4],
    ["cherry", 300, 3],
    ["melon", 300, 2],
    ["strong", 300, 1],
  ] as const) {
    start(s, flag, () => 0.03);
    const prev: number = s.legend!.total;
    stop(s, 2);
    stop(s, 1);
    s = readTransfer(writeTransfer(snapshot(s))).s;
    assert.equal(s.legend!.total, prev);
    stop(s, 0);
    assert.equal(s.left, left);
    assert.equal(s.legend!.total, prev + min);
  }
  assert.equal(s.legend!.total, 1250);
  round(s, "middleCherry");
  assert.equal(s.mode, "bonus");
  assert.equal(s.left, 1750);
  assert.equal(s.legend?.gains, 7);
  round(s, "cherry");
  assert.equal(s.left, 1780);
  round(s, "strong", 0.71);
  assert.equal(s.left, 2080);
  while (s.mode === "bonus") round(s, "bell");
  assert.equal(s.mode, "rush");
  assert(s.upper);
  assert.equal(s.left, 50);
  assert(!currentLegend(s));
  assert.equal(s.legend, null);
  assert.equal(s.points, 0);
  assert.equal(s.totalOut - s.totalIn + 500, s.coins - s.loan);
});
await test("すべての獲得段階と専用ボーナス中の上乗せ分布", () => {
  for (const [role, awards] of [
    ["miss", [50, 100, 150, 150, 150, 150, 150]],
    ["bell", [50, 100, 150, 150, 150, 150, 150]],
    ["replay", [100, 100, 150, 200, 200, 200, 200]],
    ["chance", [200, 200, 200, 200, 300, 300, 300]],
    ["cherry", [300, 300, 300, 300, 300, 500, 500]],
    ["melon", [300, 300, 300, 300, 300, 500, 500]],
    ["strong", [300, 300, 300, 300, 300, 500, 1000]],
    ["middleCherry", [500, 500, 500, 500, 500, 500, 1000]],
  ] as const) {
    assert.deepEqual(
      [0, 0.05, 0.24, 0.8, 0.888, 0.966, 0.996].map((r) => legendNote(role, r)),
      awards,
    );
  }
  for (const role of ["melon", "cherry"] as const)
    assert.deepEqual(
      [0.01, 0.625, 0.875].map((r) => extraNote(role, r)),
      [30, 50, 100],
    );
  assert.equal(extraNote("strong", 0.4999), 100);
  assert.equal(extraNote("chance", 0), 0);
});
await test("DUAL DRIVEの7Gの平均目標枚数は約1000枚", () => {
  const triggers = Object.values(triggerRates).reduce(
    (sum, rate) => sum + rate,
    0,
  );
  // Miss and bell share the same award distribution.
  const rates = { ...triggerRates, miss: 1 - triggers };
  const roles = [
    "miss",
    "replay",
    "chance",
    "cherry",
    "melon",
    "strong",
    "middleCherry",
  ] as const;
  const bounds = [0, 0.05, 0.24, 0.8, 0.888, 0.966, 0.996, 1];
  let mean = 0;
  for (const role of roles) {
    for (const [i, end] of bounds.slice(1).entries()) {
      const begin = bounds[i];
      mean += rates[role] * (end - begin) * legendNote(role, (begin + end) / 2);
    }
  }
  assert(Math.abs(7 * mean - 1000) < 1);
});
await test("押し順ミスでも特化ゾーンの再演抽選を失わない", () => {
  const s = initial();
  round(s, "legend");
  round(s, "miss");
  finishDriveJudge(s);
  for (let i = 0; i < 7; i++) round(s, "bell");
  s.left = 15;
  start(s, "bell", () => 0);
  for (const n of [1, 0, 2]) stop(s, n);
  assert.equal(s.pay, 0);
  assert.equal(s.left, 7);
  assert.equal(s.legends, 2);
  assert.equal(s.hits, 2);
  assert.equal(s.at, 1);
  assert.equal(s.top, 1);
  assert.equal(s.legend!.total, 0);
  assert.equal(s.bonusResult?.kind, "legend");
  const encore = reload(s);
  round(encore, "bell", 0);
  assert.equal(encore.bonusResult, null);
  assert.equal(encore.bonusNotice?.kind, "legend");
  assert.equal(encore.left, 7);
  assert.equal(encore.legend?.gains, 0);
  const t = reload(encore);
  round(t, "replay");
  assert.equal(t.judge?.step, "ready");
  assert(decideJudge(t));
  assert(start(t, "bell", () => 0));
  for (const reel of t.spin!.nav!) assert(stop(t, reel));
  assert.equal(t.legend?.gains, 1);
  assert.equal(t.left, 6);
  assert.equal(t.legends, 2);
  assert.equal(t.hits, 2);
});
await test("中段チェリー直撃と上位CZ成功からLIVE JUDGEに進む", () => {
  for (const mode of ["normal", "cz", "extra"] as const) {
    const s = { ...initial(), mode, left: 1 };
    assert(start(s, "", () => 0));
    assert.equal(s.spin!.role, "middleCherry");
    assert.equal(s.spin!.event, mode !== "normal" ? "" : "legend");
    for (const i of [1, 0, 2]) assert(stop(s, i));
    if (mode !== "normal") for (let i = 0; i < 3; i++) round(s, "miss");
    assert.equal(s.mode, "legend");
    assert.equal(s.judge?.drive, true);
    round(s, "miss");
    assert(start(s, "", () => 0.5));
    assert.equal(s.spin!.role, "miss");
    assert.equal(s.spin!.value, undefined);
  }
  for (const [upgrade, destination] of [
    [0.42, "rush"],
    [0.018, "legend"],
  ] as const) {
    const s: GameState = { ...initial(), left: 1, mode: "extra" };
    s.run = { part: 3, clear: false, locked: false, drive: false };
    const rolls = [0.006, 0.8, upgrade];
    assert(start(s, "", () => rolls.shift() ?? 0.8));
    assert.equal(s.spin?.role, "cherry");
    assert.equal(s.run?.clear, true);
    for (const reel of [0, 1, 2]) assert(stop(s, reel));
    assert.equal(s.mode, destination);
    assert.equal(s.judge?.drive, destination === "legend" ? true : undefined);
  }
});

await test("特化ゾーンの保存値に欠落、矛盾や未定義の枚数があれば拒否する", () => {
  const s = initial();
  round(s, "legend");
  round(s, "miss");
  finishDriveJudge(s);
  start(s, "strong", () => 0.3);
  const rejected = (fields: Record<string, unknown>) =>
    assert.throws(() => readTransfer(malformed({ s: { ...s, ...fields } })));
  rejected({ left: 8 });
  rejected({ legend: null });
  rejected({ upper: false });
  rejected({ spin: { ...s.spin, value: undefined } });
  rejected({ spin: { ...s.spin, value: 0 } });
  rejected({ spin: { ...s.spin, value: 100 } });
  rejected({ spin: { ...s.spin, repeat: true } });
  rejected({ spin: { ...s.spin, value: 126187 } });
  for (const n of [0, 1, 2]) stop(s, n);
  for (let i = 0; i < 6; i++) round(s, "bell");
  start(s, "chance", () => 0.4);
  rejected({ spin: { ...s.spin, value: 50 } });
  rejected({ spin: { ...s.spin, repeat: true } });
});
function reload(s: GameState) {
  return readTransfer(writeTransfer(snapshot(s))).s;
}
await test("DUAL確定とJUDGEは7灯を消費せず、復元後も告知レバーで賭けない", () => {
  for (const flag of ["legend", "middleCherry"] as const) {
    let s = initial();
    round(s, flag, 0.01);
    const prize = s.verdict;
    assert.equal(prize?.kind, "legend");
    assert(start(s, "replay", () => assert.fail("確定Gの先行上乗せ")));
    assert.equal(s.spin!.value, undefined);
    for (const reel of [2, 1, 0]) {
      assert(stop(s, reel));
      s = reload(s);
      assert.deepEqual(s.bonusNotice, prize);
      assert.equal(s.left, 7);
      assert.equal(s.legend?.total, 0);
      assert.equal(s.legend?.gains, 0);
      assert.equal(s.judge?.step, "win");
    }
    assert(start(s, "replay", () => assert.fail("JUDGEの先行上乗せ")));
    for (const reel of [2, 1, 0]) {
      assert(stop(s, reel));
      s = reload(s);
      assert.equal(s.left, 7);
      assert.equal(s.legend?.total, 0);
    }
    assert.equal(s.judge?.step, "ready");
    assert(!start(s));
    const budget = [s.games, s.totalIn, s.totalOut, s.replay];
    assert(decideJudge(s, () => assert.fail("当選を再抽選")));
    assert(!decideJudge(s));
    assert.deepEqual([s.games, s.totalIn, s.totalOut, s.replay], budget);
    s = reload(s);
    const spent = s.totalIn;
    assert(s.replay);
    assert(!maxBet(s));
    let draws = 0;
    assert(
      start(s, "strong", () => {
        draws++;
        return 0.999;
      }),
    );
    assert.equal(draws, 1);
    assert.equal(s.bonusNotice, null);
    assert.equal(s.totalIn, spent);
    assert.equal(s.spin!.value, 1000);
    assert.equal(s.spin!.verdict, undefined);
    assert(stop(s, 1));
    s = reload(s);
    assert(!start(s, "miss"));
    assert(stop(s, 2));
    assert.equal(s.legend?.total, 0);
    assert(stop(s, 0));
    assert.equal(s.left, 6);
    assert.equal(s.legend?.total, 1000);
    assert.equal(s.legend?.gains, 1);
    assert.equal(s.hits, 1);
    assert(maxBet(s));
    s = reload(s);
    assert(start(s, "bell", () => 0));
    for (const n of s.spin!.nav!) assert(stop(s, n));
    assert.equal(s.left, 5);
    assert.equal(s.legend?.total, 1050);
    assert.equal(s.totalIn, spent + 3);
  }
});

await test("残り1Gからの指定も確定画では消化せず、最初のレバーの実加算で払い出しへ", () => {
  const s = initial();
  round(s, "legend");
  s.left = 1;
  round(s, "bell", 0);
  assert.equal(s.mode, "legend");
  assert.equal(s.pay, 15);
  assert.equal(s.left, 1);
  const t = reload(s);
  finishDriveJudge(t);
  assert.equal(t.left, 1);
  assert(start(t, "bell", () => 0));
  for (const n of t.spin!.nav!) assert(stop(t, n));
  assert.equal(t.mode, "bonus");
  assert.equal(t.left, 50);
  assert.equal(t.legend?.gains, 1);
});
