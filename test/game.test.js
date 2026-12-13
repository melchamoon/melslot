import test from "node:test";
import assert from "node:assert/strict";
import { initial, start, stop, borrow, broke } from "../game.js";
function round(s, flag) {
  assert(start(s, flag, () => 0.99));
  assert(!start(s));
  assert(stop(s, 1));
  assert(!stop(s, 1));
  assert(stop(s, 2));
  assert(stop(s, 0));
}
test("3枚掛けとリプレイ、貸出は不足時のみ", () => {
  const s = initial();
  round(s, "bell");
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
test("CZ、AT、ボーナスと復帰", () => {
  const s = initial();
  round(s, "cz");
  assert.equal(s.left, 8);
  round(s, "at");
  assert.equal(s.left, 20);
  round(s, "bonus");
  assert.equal(s.left, 100);
  for (let i = 0; i < 7; i++) round(s, "bell");
  assert.equal(s.left, 60);
  assert.equal(s.hits, 1);
  assert.equal(s.at, 1);
});
