import assert from "node:assert/strict";
import test from "node:test";
import { clips, isClip } from "../src/collection.ts";
import { challenges } from "../src/engine/practice.ts";
import { titleAt } from "../src/film-titles.ts";

await test("課題曲は曲名を一元化し、3Dのループにタイトルを重ねない", () => {
  for (const key of ["drum", "guitar", "duo"] as const) {
    assert.equal(titleAt(key, 0.85), undefined);
    assert.equal(titleAt(key, 1.3)?.text, challenges[key][0]);
    assert.equal(clips[key][0], challenges[key][0]);
    assert.equal(titleAt(`stage-${key}`, 3), undefined);
  }
  for (const key of Object.keys(clips))
    if (isClip(key)) assert.equal(titleAt(key, 0), undefined);
});
await test("7揃いとセッション・RUSH・DUAL DRIVEの映像は遊技と同じく題字を重ねない", () => {
  for (const key of ["session", "live", "encore", "legend"] as const)
    for (const at of [0.85, 1.53, 1.85, 8.32])
      assert.equal(titleAt(key, at), undefined);
  for (const key of ["bonus", "double", "blue", "premium"])
    assert.equal(isClip(key), false);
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
