import assert from "node:assert/strict";
import test from "node:test";
import { startBlueAmount, validAmount } from "../src/engine/bonus-amount.ts";
import { triggerRates } from "../src/engine/draw-role.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";

function game() {
  const s = initial();
  s.mode = "bonus";
  s.phase = "main";
  s.bonusType = "blue";
  startBlueAmount(s);
  return s;
}

function turn(s: GameState, role: Parameters<typeof start>[1], rng = 0) {
  assert(start(s, role, () => rng));
  const before = s.amount?.value;
  assert(validAmount(s));
  assert(stop(s, 2));
  assert(!stop(s, 2));
  assert(stop(s, 1));
  assert(validAmount(s));
  assert.equal(s.amount?.value, before);
  assert(stop(s, 0));
  assert(validAmount(s));
}

await test("SKY BONUSは最初の6Gは毎回第3停止で加算し、以降のハズレと全ベルで終了する", () => {
  for (const closing of ["miss", "bell", "common"] as const) {
    const s = game();
    for (let i = 1; i <= 6; i++) {
      turn(s, closing);
      assert.deepEqual(s.amount, {
        kind: "blue",
        games: i,
        value: i * 50,
        gain: 50,
      });
    }
    turn(s, closing);
    assert.equal(s.amount, null);
    assert.deepEqual(s.amountResult, { kind: "blue", value: 300, last: 0 });
    assert.equal(s.left, 300);
  }
});

await test("SKY BONUSは6G目まで大量に獲得しても継続し、7G目以降は内部成立役で上乗せする", () => {
  const s = game();
  s.points = 100;
  const picks = [
    ["cherry", 0, 100],
    ["melon", 0.1, 200],
    ["chance", 0.85, 300],
    ["strong", 0, 100],
    ["middleCherry", 0.67, 300],
    ["strong", 0.1, 200],
    ["replay", 0, 50],
    ["replay", 0.5, 100],
    ["cherry", 0.99, 300],
    ["strong", 0.95, 500],
    ["middleCherry", 0.99, 500],
  ] as const;
  let total = 0;
  for (const [role, rng, gain] of picks) {
    turn(s, role, rng);
    total += gain;
    assert.equal(s.amount?.value, total);
    assert.equal(s.left, 0);
    assert.equal(s.points, 100);
    assert.deepEqual(s.boxes, []);
  }
  turn(s, "miss");
  assert.equal(s.left, total);
  assert.equal(s.points, 100);
  turn(s, "bell");
  assert.equal(s.points, 105);
});

await test("SKY BONUSのベルは共通と左中右のみで、別の押し順ベルは抽選しない", () => {
  for (const [flag, role, nav, order, pay] of [
    ["common", "bell", null, [2, 0, 1], 15],
    ["bell", "bell", [0, 1, 2], [0, 1, 2], 15],
    ["bell", "bell", [0, 1, 2], [2, 0, 1], 0],
    ["orderBell", "miss", null, [2, 0, 1], 0],
  ] as const) {
    const s = game();
    assert(start(s, flag, () => 0.98));
    assert.equal(s.spin?.role, role);
    assert.deepEqual(s.spin?.nav, nav);
    assert.equal(!!s.spin?.common, flag === "common");
    for (const reel of order) assert(stop(s, reel));
    assert.equal(s.pay, pay);
    assert.equal(s.amount?.value, 50);
    assert.equal(s.message, "");
  }
});

await test("SKY BONUSの平均目標枚数は385枚付近になる", () => {
  const t = triggerRates;
  const rare = t.cherry + t.melon + t.chance;
  const strong = t.strong + t.middleCherry;
  const extend = t.replay + rare + strong;
  function mean(role: Parameters<typeof turn>[1], bounds: number[]) {
    return bounds.slice(1).reduce((sum, end, i) => {
      const begin = bounds[i];
      const s = game();
      turn(s, role, (begin + end) / 2);
      return sum + (end - begin) * s.amount!.gain;
    }, 0);
  }
  const reward =
    t.replay * mean("replay", [0, 0.5, 1]) +
    rare * mean("cherry", [0, 0.1, 0.85, 1]) +
    strong * mean("strong", [0, 0.1, 0.67, 0.95, 1]);
  assert(
    Math.abs(6 * (50 * (1 - extend) + reward) + reward / (1 - extend) - 385) <
      0.1,
  );
});

await test("SKY BONUSの保存チェックはゲーム数・成立役・加算額の矛盾を拒否する", () => {
  const s = game();
  assert(start(s, "miss", () => 0));
  const a = s.amount;
  assert(a);
  assert(validAmount(s));
  a.gain = 100;
  assert(!validAmount(s));
  a.gain = 50;
  a.games = 6;
  assert(!validAmount(s));
  const weak = game();
  assert(start(weak, "cherry", () => 0.99));
  weak.amount!.gain = 500;
  assert(!validAmount(weak));
});
