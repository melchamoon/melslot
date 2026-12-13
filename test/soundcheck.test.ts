import { test } from "node:test";
import assert from "node:assert/strict";
import { clickPeriod, estimate, hearTap } from "../src/timing.ts";
await test("8拍の音合わせで二重入力と範囲外の拍を除き、外れ値の影響を抑える", () => {
  const taps = new Map<number, number>();
  for (const t of [-600, -251, 251, Number.NaN, Infinity, 8 * clickPeriod])
    assert(!hearTap(taps, t));
  for (const [i, d] of [53, 60, -237, 43, 39, 54, 50, 59].entries()) {
    assert(hearTap(taps, i * clickPeriod + d));
    assert(!hearTap(taps, i * clickPeriod + d + 8));
  }
  assert.deepEqual(estimate(taps), { offset: 50, spread: 8 });
});
await test("5拍未満とばらつきの大きいサンプルは採用しない。両端は±250msまで", () => {
  for (const offsets of [
    [125, 125, 125, 125],
    [-221, 207, -3, -130, 98, 24, 224],
  ]) {
    const taps = new Map<number, number>();
    offsets.forEach((ms, i) => hearTap(taps, clickPeriod * i + ms));
    assert.equal(estimate(taps), undefined);
  }
  for (const d of [-250, -248, -102, 0, 155, 249, 250]) {
    const taps = new Map<number, number>();
    for (let i = 0; i < 8; i++) hearTap(taps, clickPeriod * i + d);
    assert.equal(estimate(taps)?.offset, Math.round(d / 5) * 5);
  }
});
