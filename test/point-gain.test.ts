import test from "node:test";
import assert from "node:assert/strict";
import type { Flag, GameState, JudgeKind } from "../src/engine/types.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import { beforeSettlement } from "../src/scene-view.ts";
import { pointGain, pointMeter } from "../src/point-gain.ts";
import { isBonus } from "../src/engine/rules.ts";
import { enterBonus } from "./support.ts";

await test("ライブポイントは満タンの間だけMAX。再表示・上限超過・消費後も次の宝箱までの進捗を読み上げる", () => {
  for (const points of [0, 125, 995, 999, 1000, 1000, 1250, 0, 995]) {
    const value = points >= 1000 ? 100 : points % 100;
    assert.deepEqual(pointMeter(points), {
      value,
      full: points >= 1000,
      label: points < 1000 ? value + "/100" : "MAX",
      spoken: "100ポイント中" + value + "ポイント",
    });
  }
});

function turn(s: GameState, role: Flag, roll = 0.5, wrong = false) {
  assert(start(s, role, () => roll));
  const spin = s.spin!;
  const order = (spin.nav ?? [0, 1, 2]).slice();
  if (wrong) order.reverse();
  assert(stop(s, order[0]));
  assert(stop(s, order[1]));
  const before = beforeSettlement(s);
  assert(stop(s, order[2]));
  return pointGain(before, spin, s);
}
// Sevens enter through LIVE JUDGE. Blue pays after its amount rounds.
function bonus(type: Flag | JudgeKind) {
  const s = initial();
  if (isBonus(type)) enterBonus(s, type);
  else assert.equal(turn(s, type), 0);
  do assert.equal(turn(s, "miss"), 0);
  while (s.amount);
  return s;
}

await test("表示値はボーナス消化中に増えたライブポイントだけ。払い出しや押し順とは独立", () => {
  for (const type of ["bonus", "blue", "double"] as const) {
    const s = bonus(type);
    const bell = 5;
    assert.equal(turn(s, "bell", 0.5, true), bell);
    assert.equal(s.pay, 0);
    assert.equal(turn(s, "common"), bell);
    assert.equal(s.pay, 15);
    assert.equal(s.points, bell * 2);
    assert.equal(turn(s, "miss"), 0);
  }
  assert.equal(turn(bonus("double"), "replay"), 10);
  for (const type of ["at", "legend", "top"] as const)
    assert.equal(turn(bonus(type), "bell"), 0);
});

await test("上限直前と中段チェリーは満タンまでの差分だけ加算。超過分は増やさない", () => {
  const s = bonus("bonus");
  s.points = 995;
  assert.equal(turn(s, "strong", 0.99), 5);
  assert.equal(s.points, 1000);
  assert.equal(pointMeter(s.points).label, "MAX");
  assert.equal(turn(s, "bell"), 0);
  s.points = 1250;
  assert.equal(turn(s, "strong"), 0);
  const cherry = bonus("blue");
  assert.equal(turn(cherry, "middleCherry"), 1000);
  assert.equal(turn(cherry, "middleCherry"), 0);
});

await test("最終Gで和楽器か上位再セットに消費しても、そのGの正味の加算だけを残す", () => {
  for (const upper of [true, false]) {
    const s = bonus("blue");
    Object.assign(s, { upper, phase: "st", left: 15, points: 995 });
    assert.equal(turn(s, "bell", 0.91), 5);
    assert.equal(s.mode, upper ? "rush" : "extra");
    assert.equal(s.points, 0);
    assert.equal(pointMeter(s.points).label, "0/100");
    assert.equal(s.boxes.at(-1)?.reward, "max");
    assert(s.bonusResult);
  }
});

await test("未開封の特別ギフトは予告せず、開封したゲームにだけMAXまでの差を含める", () => {
  // Special gifts belong to an upper set. A rare role during the upper
  // blue seven's acceleration starts the super one.
  const s = bonus("blue");
  Object.assign(s, { upper: true, setting: 1, points: 90 });
  // A regular gift on the chance, then a special gift on the bell.
  turn(s, "chance", 0.1);
  assert.equal(s.points, 190);
  assert.equal(s.boxes[0].tone, "white");
  assert.equal(s.accel, 2);
  Object.assign(s, { phase: "st", left: 20 });
  assert.equal(turn(s, "bell", 0.01), 20);
  assert.deepEqual(s.boxes[1], { tone: "special", reward: "max" });
  assert.equal(s.points, 210);
  assert.equal(turn(s, "bell"), 790);
  assert.equal(s.points, 0);
  assert.equal(s.phase, "main");
});
