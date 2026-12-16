import assert from "node:assert/strict";
import test from "node:test";
import { titleAt } from "../src/film-titles.ts";

await test("課題曲と3Dのループに動画用の題字を重ねない", () => {
  for (const key of ["drum", "guitar", "duo"] as const) {
    assert.equal(titleAt(key, 1.3), undefined);
    assert.equal(titleAt(`stage-${key}`, 3), undefined);
  }
});
await test("セッション・RUSH・DUAL DRIVEの試写に題字を重ねない", () => {
  for (const key of ["session", "live", "encore", "legend"] as const)
    for (const at of [0.85, 1.53, 1.85, 8.32])
      assert.equal(titleAt(key, at), undefined);
});
await test("フィナーレとOPは最後のカットで表示", () => {
  for (const [clip, at] of [
    ["opening", 14.16],
    ["finale", 11.21],
  ] as const) {
    assert.equal(titleAt(clip, at - 0.01), undefined);
    assert(titleAt(clip, at));
  }
});
