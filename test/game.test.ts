import type { GameState, Flag } from "../src/engine/types.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { initial, start, stop, borrow, broke } from "../src/engine/game.ts";
import { enterBonus } from "./support.ts";
function round(s: GameState, flag: Flag | "") {
  assert(start(s, flag, () => 0.99));
  assert(!start(s));
  const [a, b, c] = s.spin!.nav || [1, 2, 0];
  assert(stop(s, a));
  assert(!stop(s, a));
  assert(stop(s, b));
  assert(stop(s, c));
}
await test("3枚掛けとリプレイ、貸出は不足時のみ", () => {
  const s = initial();
  round(s, "common");
  assert.equal(s.coins, 512);
  s.coins = 3;
  round(s, "replay");
  assert(!broke(s));
  round(s, "miss");
  assert(broke(s));
  assert(!start(s));
  borrow(s);
  borrow(s);
  assert.equal(s.loan, 500);
  assert.equal(s.coins, 500);
});
await test("CZ、AT、ボーナスと復帰", () => {
  const s = initial();
  round(s, "cz");
  assert.equal(s.left, 8);
  round(s, "at");
  assert.equal(s.left, 100);
  for (let i = 0; i < 8; i++) round(s, "bell");
  assert.equal(s.left, 20);
  enterBonus(s, "bonus");
  assert.equal(s.left, 100);
  for (let i = 0; i < 7; i++) round(s, "bell");
  assert.equal(s.left, 50);
  assert.equal(s.hits, 1);
  assert.equal(s.at, 1);
});
await test("超セッションは突入後4段階で成功し通常の天井は850G", () => {
  const s = initial();
  round(s, "high");
  round(s, "miss");
  round(s, "strong");
  for (let i = 0; i < 3; i++) round(s, "miss");
  assert.equal(s.games, 6);
  assert.equal(s.left, 100);
  assert.equal(s.bonusType, "opening");
  assert.equal(s.at, 1);
  // Three games of the omen lead to the 850th.
  const t = initial();
  t.since = 846;
  for (let i = 0; i < 3; i++) round(t, "miss");
  assert.equal(t.at, 0);
  round(t, "miss");
  assert.equal(t.at, 1);
});
await test("前半は残数を維持し後半は10Gに戻す", () => {
  const s = initial();
  enterBonus(s, "bonus");
  for (let i = 0; i < 7; i++) round(s, "bell");
  round(s, "miss");
  enterBonus(s, "bonus");
  for (let i = 0; i < 7; i++) round(s, "bell");
  // The JUDGE lever from the normal game starts a 50 G set and uses 1 G.
  assert.equal(s.left, 47);
  for (let i = 0; i < 48; i++) round(s, "miss");
  assert.equal(s.phase, "st");
  assert.equal(s.left, 9);
  enterBonus(s, "bonus");
  for (let i = 0; i < 7; i++) round(s, "bell");
  assert.equal(s.left, 10);
  for (let i = 0; i < 10; i++) round(s, "miss");
  assert.equal(s.mode, "normal");
});
await test("ナビミスは今回の払出のみ失い、ATの進行には影響しない", () => {
  const s = initial();
  round(s, "at");
  round(s, "miss");
  start(s, "bell", () => 0.1);
  const [a, b, c] = s.spin!.nav!;
  stop(s, b);
  stop(s, a);
  stop(s, c);
  assert.equal(s.pay, 1);
  assert.equal(s.left, 85);
});
await test("1000ptから上位CZを経て上位AT、虹の再セット", () => {
  const s = initial();
  enterBonus(s, "bonus");
  for (let i = 0; i < 7; i++) round(s, "bell");
  s.points = 1000;
  s.left = 1;
  round(s, "miss");
  assert.equal(s.mode, "extra");
  assert.equal(s.left, 8);
  round(s, "miss");
  round(s, "strong");
  for (let i = 0; i < 3; i++) round(s, "miss");
  assert(s.upper);
  round(s, "miss");
  assert.equal(s.left, 50);
  s.points = 1000;
  s.left = 1;
  round(s, "miss");
  assert.equal(s.left, 50);
  assert.equal(s.points, 0);
});
await test("スタンプはリプレイ12回で追加抽選。初回失敗後に練習を再開", () => {
  const s = initial();
  round(s, "stamp");
  for (let i = 1; i <= 11; i++) {
    round(s, "replay");
    assert.equal(s.stamps, i);
  }
  round(s, "replay");
  assert.equal(s.stamps, null);
  assert.equal(s.cue!.left, 8);
  for (const target of [8, 16]) {
    assert.equal(s.cue?.course?.target, target);
    for (let i = 0; i < 8; i++) round(s, "miss");
    assert.equal(s.cue.left, 3);
    for (let i = 0; i < 3; i++) round(s, "miss");
  }
  assert(!s.cue);
  assert.equal(s.mode, "normal");
});
await test("予告中のスタンプ当選で超セッション、天井は予告に優先", () => {
  const s = initial();
  round(s, "prelude");
  s.stamps = 11;
  start(s, "replay", () => 0.1);
  for (const i of [0, 1, 2]) stop(s, i);
  assert.equal(s.cue!.prize, "high");
  round(s, "miss");
  round(s, "miss");
  assert.equal(s.mode, "cz");
  assert.equal(s.high, true);
  round(s, "prelude");
  s.since = 846;
  for (let i = 0; i < 4; i++) round(s, "miss");
  assert.equal(s.mode, "bonus");
  assert.equal(s.cue, null);
});
