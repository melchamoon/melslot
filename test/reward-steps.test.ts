import test from "node:test";
import assert from "node:assert/strict";
import { initial, start, stop } from "../src/engine/game.ts";
import type { Flag, GameState, JudgeKind } from "../src/engine/types.ts";
import { isBonus } from "../src/engine/rules.ts";
import { enterBonus, finishDriveJudge } from "./support.ts";
import { payoutSteps, rewardStep } from "../src/reward-steps.ts";
import { beforeSettlement } from "../src/scene-view.ts";

function play(s: GameState, flag: Flag, rate = 0.5, wrong = false) {
  assert(start(s, flag, () => rate));
  const spin = s.spin!;
  const order = [...(spin.nav ?? [0, 1, 2])];
  if (wrong) order.reverse();
  for (const i of order.slice(0, 2)) assert(stop(s, i));
  const before = beforeSettlement(s);
  assert(stop(s, order[2]));
  return rewardStep(s, before, spin);
}

// Sevens enter through LIVE JUDGE. Blue pays after its amount rounds.
function bonus(flag: Flag | JudgeKind, points = 0) {
  const s = initial();
  if (isBonus(flag)) enterBonus(s, flag);
  else assert.equal(play(s, flag), undefined);
  do assert.equal(play(s, "miss"), undefined);
  while (s.amount);
  if (s.judge?.drive) finishDriveJudge(s);
  s.points = points;
  return s;
}

await test("払出各桁は小計を経ずに元の実額を構成し、4桁以上も区切らない", () => {
  for (const paid of [0, 1, 15, 99, 100, 299, 300, 514, 1005, 9999999]) {
    const { text, digits, strength, places } = payoutSteps(paid);
    assert.equal(text, String(paid));
    assert.equal(digits.join(""), text);
    assert.equal(digits.length, String(paid).length);
    assert(digits.every((n) => /^\d$/.test(n)));
    assert.equal(places, digits.length);
    if (!paid) assert.equal(strength, "quiet");
  }
  assert.deepEqual(payoutSteps(1005).digits, ["1", "0", "0", "5"]);
  assert.equal(payoutSteps(15).strength, "single");
  assert.equal(payoutSteps(100).strength, "band");
  assert.equal(payoutSteps(514).strength, "hall");
});
await test("実際に増えた分を表示し、新たに届いたギフトだけが光る", () => {
  const s = bonus("bonus", 95);
  const first = play(s, "bell", 0.5, true);
  assert.equal(s.pay, 1);
  assert.equal(s.points, 100);
  assert.equal(first?.value, 5);
  assert.equal(first.pulse, "small");
  assert.deepEqual(first.gifts, s.boxes);
  const medium = play(s, "cherry", 0.5);
  assert.equal(medium?.value, 50);
  assert.equal(medium.pulse, "medium");
  assert.deepEqual(medium.gifts, []);
  const strong = play(s, "strong", 0.999);
  assert.equal(strong?.value, 300);
  assert.equal(strong.pulse, "large");
  assert.deepEqual(strong.gifts, s.boxes.slice(1));
  assert.equal(play(s, "miss"), undefined);
});
await test("995ptから+5で金の宝箱、直撃では架空のギフトを表示しない", () => {
  const s = bonus("blue", 995);
  assert.deepEqual(play(s, "bell", 0.91), {
    value: 5,
    pulse: "full",
    gifts: [{ tone: "max", reward: "max" }],
  });
  assert.equal(s.points, 1000);
  assert.equal(play(s, "strong"), undefined);
  const direct = bonus("bonus");
  const step = play(direct, "middleCherry");
  assert.equal(step?.pulse, "full");
  assert.equal(step.value, 1000);
  assert.deepEqual(step.gifts, []);
  assert.deepEqual(direct.boxes, []);
});
await test("特別ギフトの中身は開封前に示唆しない。消費後は直前の残り分で判定する", () => {
  // Special gifts belong to an upper set. A rare role during the upper
  // blue seven's acceleration starts the super one.
  const s = bonus("blue");
  Object.assign(s, { upper: true, setting: 1, points: 90 });
  // A regular gift on the chance, then a special gift on the bell.
  play(s, "chance", 0.1);
  assert.equal(s.points, 190);
  assert.equal(s.boxes[0].tone, "white");
  assert.equal(s.accel, 2);
  Object.assign(s, { phase: "st", left: 20 });
  const first = play(s, "bell", 0.01);
  assert.equal(s.boxes[1].reward, "max");
  assert.equal(first?.pulse, "small");
  assert.equal(first.value, 20);
  assert.deepEqual(first.gifts, [s.boxes[1]]);
  const final = play(s, "bell");
  assert.equal(s.points, 0);
  assert.equal(final?.pulse, "full");
  assert.equal(final.value, 790);
  assert.deepEqual(final.gifts, []);
  // Two bells and the chance that started the super acceleration.
  assert.equal(s.bonusResult?.paid, 31);
});
await test("プロローグはほかのボーナスと同じギフト演出を発火し、DUALは発火しない", () => {
  for (const kind of ["at", "top"] as const) {
    const s = bonus(kind, 95);
    const step = play(s, "bell");
    assert.equal(step?.value, 5);
    assert.deepEqual(step.gifts, s.boxes);
    assert.equal(step.gifts.length, 1);
  }
  assert.equal(play(bonus("legend"), "bell"), undefined);
});
