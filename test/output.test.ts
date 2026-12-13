import test from "node:test";
import assert from "node:assert/strict";
import { outputCurve } from "../src/output.ts";

await test("音声出力は無音と通常の音量を保ち、正負両方のピークだけを滑らかに抑える", () => {
  const curve = outputCurve();
  const center = (curve.length - 1) / 2;
  assert.equal(curve[center], 0);
  for (let i = 1; i <= center; i++) {
    const sample = curve[center + i];
    assert.equal(curve[center - i], -sample);
    assert(sample >= curve[center + i - 1]);
    assert(sample <= 0.9);
    const x = (i * 4) / center;
    if (x <= 0.625) assert.equal(sample, x);
    else assert(sample > 0.625 && sample <= x);
  }
  assert(curve[center + center / 4] > 0.84);
});
