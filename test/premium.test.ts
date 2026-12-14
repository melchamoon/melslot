import assert from "node:assert/strict";
import test from "node:test";
import { initial, start, stop } from "../src/engine/game.ts";

await test("デバッグのプレミアは従来どおり500枚・超加速の専用ボーナス", () => {
  const s = initial();
  assert(start(s, "premium", () => 0.01));
  for (const i of [1, 0, 2]) assert(stop(s, i));
  assert.equal(s.bonusType, "premium");
  assert.equal(s.lastClip, "premium");
  assert.equal(s.left, 500);
  assert.equal(s.accel, 2);
  assert.equal(s.attack, null);
  assert.equal(s.top, 1);
  assert.equal(s.forced, 1);
});
