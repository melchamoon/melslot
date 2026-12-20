import assert from "node:assert/strict";
import test from "node:test";
import { revivalRates } from "../src/engine/story-lights.ts";

await test("金Vと失敗告知レバーでの当選も分母に含めて復活を配分する", () => {
  const rates = { hit: 0.02, miss: 0.07, upgrade: 0.04 };
  const { win, lost } = revivalRates(rates);
  const pending = lost * (rates.upgrade + rates.miss);
  const eligible = rates.hit + rates.miss - pending;
  const wins = rates.upgrade + rates.miss - pending * (1 - rates.upgrade);
  assert(Math.abs((win * eligible) / wins - 0.15) < 1e-10);
  assert.equal(revivalRates({ hit: 0, miss: 0, upgrade: 0.05 }).win, 0);
});
