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
await test("カウントの変わり目と開幕の直前に古い数字が残らない", () => {
  const countdown = (time: number) => titleAt("countdown", time)?.text;
  assert.deepEqual([0.48, 0.5, 0.99, 1, 1.5, 2.24, 2.26, 2.5].map(countdown), [
    undefined,
    "3",
    "3",
    "2",
    "1",
    "1",
    undefined,
    "EXTRA TRACK",
  ]);
  assert.equal(titleAt("premium", 1.64)?.text, "PREMIUM LIVE");
  assert.equal(titleAt("premium", 3.71), undefined);
  assert.equal(titleAt("premium", 7.4)?.text, "EXCELLENT！");
});
await test("導光板の点灯中からボーナスを表示。フィナーレとOPは最後のカットで表示", () => {
  for (const key of ["bonus", "double"] as const) {
    assert.equal(titleAt(key, 1.21), undefined);
    assert.match(titleAt(key, 1.22)?.text ?? "", /BONUS/);
  }
  for (const [clip, at] of [
    ["opening", 14.16],
    ["finale", 11.21],
    ["legend", 8.32],
    ["episode", 5.48],
    ["blue", 2.61],
    ["session", 1.53],
    ["live", 1.85],
    ["encore", 0.85],
  ] as const) {
    assert.equal(titleAt(clip, at - 0.01), undefined);
    assert(titleAt(clip, at));
  }
});
