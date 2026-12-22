import assert from "node:assert/strict";
import { test } from "node:test";
import { colors, defaults, freezePlan } from "../src/freeze-plan.ts";

await test("青は1回、緑・赤・虹は青から直接昇格して2回で判定する", () => {
  for (const [i, color] of colors.entries()) {
    const plan = freezePlan(color, false, "studio");
    assert.deepEqual(plan.locks, i === 0 ? [0] : [0, 2655]);
    assert.equal(plan.duration, i === 0 ? 2655 : 5350);
    assert.equal(plan.won, color === "rainbow");
  }
});
await test("昇格までの待機と判定までの待機を独立に変えられる", () => {
  const waits = { ...defaults, blueGreen: 0, blueRed: 10000, red: 1 };
  const red = freezePlan("red", true, "paper", waits);
  assert.deepEqual(red.locks, [0, 10155]);
  assert.equal(red.duration, 10351);
  assert.equal(freezePlan("blue", false, "studio", waits).duration, 2655);
  assert.equal(freezePlan("green", false, "high", waits).duration, 2850);
});
