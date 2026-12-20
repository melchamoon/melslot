import assert from "node:assert/strict";
import test from "node:test";
import { titleAt } from "../src/film-titles.ts";

await test("課題曲と3Dのループに動画用の題字を重ねない", () => {
  for (const key of ["drum", "guitar", "duo"] as const) {
    assert.equal(titleAt(key, 1.3), undefined);
    assert.equal(titleAt(`stage-${key}`, 3), undefined);
  }
});
await test("RUSHの試写に題字を重ねない", () => {
  for (const key of ["live", "encore"] as const)
    for (const at of [0.85, 1.53, 1.85, 8.32])
      assert.equal(titleAt(key, at), undefined);
});
await test("フィナーレは最後のカットで表示", () => {
  assert.equal(titleAt("finale", 11.2), undefined);
  assert(titleAt("finale", 11.21));
});
