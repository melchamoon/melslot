import assert from "node:assert/strict";
import test from "node:test";
import { initial } from "../src/engine/game.ts";
import { chargeWeights, revivalRates } from "../src/engine/story-lights.ts";

await test("金Vと失敗告知レバーでの当選も分母に含めて復活を配分する", () => {
  const rates = { hit: 0.02, miss: 0.07, upgrade: 0.04 };
  const s = initial();
  const { win, lost } = revivalRates(s, rates);
  const pending = lost * (rates.upgrade + rates.miss);
  const eligible = rates.hit + rates.miss - pending;
  const wins = rates.upgrade + rates.miss - pending * (1 - rates.upgrade);
  const weights = chargeWeights(s, rates);
  const byColor = weights.hit.map(
    (weight, i) =>
      rates.hit * weight +
      rates.miss * weights.miss[i] * (1 - (1 - rates.upgrade) ** (i + 2)),
  );
  assert(Math.abs(byColor.reduce((a, b) => a + b, 0) - eligible) < 1e-10);
  const revived = byColor.map((weight, i) => weight * win[i]);
  assert(Math.abs(revived.reduce((a, b) => a + b, 0) / wins - 0.15) < 1e-10);
  assert.deepEqual(
    revivalRates(s, { hit: 0, miss: 0, upgrade: 0.05 }).win,
    [0, 0, 0],
  );
});
