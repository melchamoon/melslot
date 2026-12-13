import type { GameState, Flag, Instrument } from "../src/engine/types.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { initial, start, stop } from "../src/engine/game.ts";
import { awardPoints, pointDraw, level } from "../src/engine/rush.ts";
function round(s: GameState, flag: Flag | "", rng = () => 0.99) {
  assert(start(s, flag, rng));
  for (const i of s.spin!.nav || [0, 1, 2]) assert(stop(s, i));
}
function live(track: Instrument = "drum"): GameState {
  return { ...initial(), mode: "rush", phase: "main", left: 20, track };
}
await test("楽器対応役は必ずHOLDし、確定までG数を消費しない", () => {
  for (const [track, role] of [
    ["drum", "cherry"],
    ["guitar", "melon"],
  ] as const) {
    const s = live(track);
    round(s, role);
    assert.equal(s.left, 20);
    assert.equal(s.hold!.left, 2);
    assert.equal(s.pay, role === "cherry" ? 2 : 5);
    round(s, "miss");
    assert.equal(s.left, 20);
    assert.equal(s.hold!.left, 1);
    round(s, "miss");
    assert.equal(s.mode, "bonus");
    assert.equal(s.hold, null);
    assert.equal(s.resume, 19);
    assert.equal(s.hits, 1);
    assert.deepEqual(s.centers, [0, 0, 0]);
  }
});
await test("HOLD中の強セッション目でダブルへ昇格", () => {
  const s = initial();
  round(s, "hold");
  round(s, "strong");
  assert.equal(s.hold!.prize, "double");
  round(s, "miss");
  assert.equal(s.left, 200);
  assert.equal(s.lastClip, "double");
});
await test("一時スキルは対応役で消費し、Wランプはハズレ後も次の当選まで継続", () => {
  const s = live();
  s.points = 95;
  const seq = [0.1, 0];
  const gift = pointDraw(s, "bell", () => seq.shift()!);
  assert.deepEqual(gift.gifts, [0]);
  awardPoints(s, gift);
  assert.equal(level(s, 0), 1);
  awardPoints(s, { gain: 100, gifts: [4] });
  round(s, "replay");
  assert.equal(level(s, 0), 0);
  assert(s.hold);
  assert(!s.hold.prize);
  round(s, "miss");
  round(s, "miss");
  assert.equal(s.left, 19);
  assert(s.doubleNext);
  round(s, "cherry");
  round(s, "miss");
  round(s, "miss");
  assert.equal(s.bonusType, "double");
  assert(!s.doubleNext);
});
await test("上位は常にチェリーとスイカがVで、当選は200枚以上", () => {
  const s = live();
  s.upper = true;
  assert.equal(level(s, 1), 2);
  assert.equal(level(s, 2), 2);
  round(s, "melon");
  round(s, "miss");
  round(s, "miss");
  assert.equal(s.left, 200);
});
