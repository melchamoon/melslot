import assert from "node:assert/strict";
import { test } from "node:test";
import { createLadder, lean } from "../src/pace.ts";
import { drawing } from "../src/picture-quality.ts";

await test("2段下げると画面の合成も軽くし、画質が100%に戻るまで続ける", (t) => {
  t.after(() => (drawing.quality = "auto"));
  const ladder = createLadder();
  const drop = (now: number) => {
    for (let i = 0; i < 3; i++) ladder.late(now);
  };
  drop(0);
  assert.equal(lean(), false);
  drop(0);
  assert.equal(lean(), true);
  // The first step back is not enough, or it would swing back and forth.
  const later = 70000;
  for (let i = 0; i < 30; i++) ladder.punctual(later);
  assert.deepEqual([ladder.level, lean()], [1, true]);
  drawing.quality = "high";
  assert.equal(lean(), false);
  drawing.quality = "auto";
  for (let i = 0; i < 30; i++) ladder.punctual(later);
  assert.deepEqual([ladder.level, lean()], [0, false]);
  drawing.quality = "light";
  assert.equal(lean(), true);
});
