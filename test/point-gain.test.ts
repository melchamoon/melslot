import test from "node:test";
import assert from "node:assert/strict";
import type { Flag, GameState } from "../src/engine/types.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import { beforeSettlement } from "../src/scene-view.ts";
import { pointGain } from "../src/point-gain.ts";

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
function bonus(type: Flag) {
  const s = initial();
  assert.equal(turn(s, type), 0);
  assert.equal(turn(s, "miss"), 0);
  return s;
}

await test("表示値はボーナス消化中に増えたライブポイントだけ。払い出しや押し順とは独立", () => {
  for (const type of [
    "bonus",
    "blue",
    "episode",
    "double",
    "premium",
  ] as const) {
    const s = bonus(type);
    const bell = type === "premium" ? 20 : 5;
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

await test("上限直前の加算と中段チェリーの到達分。MAX・旧セーブの超過分は表示しない", () => {
  const s = bonus("bonus");
  s.points = 995;
  assert.equal(turn(s, "strong", 0.99), 5);
  assert.equal(s.points, 1000);
  assert.equal(turn(s, "bell"), 0);
  s.points = 1250;
  assert.equal(turn(s, "strong"), 0);
  const cherry = bonus("episode");
  assert.equal(turn(cherry, "middleCherry"), 1000);
  assert.equal(turn(cherry, "middleCherry"), 0);
});

await test("最終Gで和楽器か上位再セットに消費しても、そのGの正味の加算だけを残す", () => {
  for (const upper of [true, false]) {
    const s = bonus("episode");
    Object.assign(s, { upper, phase: "st", left: 15, points: 995 });
    assert.equal(turn(s, "bell", 0.91), 5);
    assert.equal(s.mode, upper ? "rush" : "extra");
    assert.equal(s.points, 0);
    assert.equal(s.boxes.at(-1)?.reward, "max");
    assert(s.bonusResult);
  }
});

await test("未開封の特別ギフトは予告せず、開封したゲームにだけMAXまでの差を含める", () => {
  const s = bonus("premium");
  Object.assign(s, { phase: "st", left: 20, points: 90 });
  assert.equal(turn(s, "bell", 0.01), 20);
  assert.deepEqual(s.boxes, [{ tone: "special", reward: "max" }]);
  assert.equal(s.points, 110);
  assert.equal(turn(s, "bell"), 890);
  assert.equal(s.points, 0);
  assert.equal(s.phase, "main");
});
