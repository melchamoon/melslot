import test from "node:test";
import assert from "node:assert/strict";
import { sampleStories, sections } from "../tools/story-rates.ts";
import { rushDraw } from "../src/engine/rush.ts";
import { initial } from "../src/engine/game.ts";
import { chargeWeights, initialMove } from "../src/engine/story-lights.ts";
import { storyRates } from "../src/engine/st-trigger.ts";
import { validStory } from "../src/engine/hold-story.ts";
await test("通常と上位の各区間を合算し、初回通常50%・当選の約15%が復活・復活確定・初回赤カットイン期待度75%。初回技は8種のみ", () => {
  let normal = 0,
    normalWins = 0,
    red = 0,
    redWins = 0;
  for (const section of sections) {
    const { all } = sampleStories(section, 1, 40000, 0x12345678);
    assert(all.ultimate > 0);
    assert.equal(all.cuts[0][8], null);
    assert(all.cuts[0].slice(0, 8).every((n) => n !== null));
    assert.equal(all.expectation.length, 3);
    assert(all.expectation[2] !== null && all.expectation[2] < 100);
    assert.deepEqual(
      all.expectation,
      [...all.expectation].sort((a, b) => Number(a) - Number(b)),
    );
    normal += all.normalCuts;
    normalWins += all.normalWins;
    assert(all.noCutWin !== null && all.noCutWin > 0);
    // The upper main section wins so often that wins are left without a cut.
    const [phase, , upper] = section;
    if (phase !== "main" || !upper) assert(all.noCutWin < 50);
    red += all.red;
    redWins += all.redWins;
    assert.equal(all.revivalWin, 100);
    assert(Math.abs(all.revivalShare! - 15) < 1);
  }
  assert(Math.abs(normalWins / normal - 0.5) < 0.03);
  assert(Math.abs(redWins / red - 0.75) < 0.03);
});
await test("失敗予定のゲームに演出抽選はなく、当選権を書き換える", () => {
  const s = initial();
  s.mode = "rush";
  s.phase = "main";
  s.rematch = { part: 1, story: "answer" };
  assert(!rushDraw(s, "miss", () => assert.fail())?.pursuit);
  assert(!rushDraw(s, "strong", () => 0)?.pursuit);
  s.rematch.right = { floor: "bonus" };
  assert(rushDraw(s, "miss", () => assert.fail())?.pursuit);
  const h = {
    part: 1,
    story: "unison",
    left: 1,
    total: 2,
    peak: 4,
    move: 9,
  } as const;
  assert(!validStory({ ...h, right: { floor: "bonus" } }));
  assert(!validStory({ ...h, pursuit: true }));
  assert(validStory({ ...h, right: { floor: "bonus" }, pursuit: true }));
});

await test("上位前半の色別期待度・復活比率を維持し、全区間で赤枠75%以上", () => {
  const { all } = sampleStories(sections[2], 6, 80000, 0x12345678);
  for (const [i, target] of [37.28, 33.46, 29.26].entries())
    assert(Math.abs(all.appearance[i]! - target) < 1);
  for (const [i, target] of [52.64, 62.32, 75].entries())
    assert(Math.abs(all.expectation[i]! - target) < 1.5);
  assert.deepEqual(all.revivalColors, [0, 0, 100]);
  for (const setting of [0, 1, 2, 3, 4, 5, 6, 7] as const)
    for (const [phase, left, upper] of sections)
      for (const track of ["drum", "guitar"] as const)
        for (let lamps = 0; lamps < 81; lamps++) {
          const s = initial();
          Object.assign(s, {
            setting,
            mode: "rush",
            phase,
            left,
            upper,
            track,
          });
          s.stLamps = s.stLamps.map((_, i) => Math.floor(lamps / 3 ** i) % 3);
          const rates = storyRates(s);
          const weights = chargeWeights(s, rates);
          const { miss, upgrade } = rates;
          const appearances = weights.hit.map(
            (w, i) => w * upgrade + weights.miss[i] * miss,
          );
          assert(
            appearances[0] > appearances[1] && appearances[1] > appearances[2],
          );
          assert(
            weights.hit
              .concat(weights.miss)
              .every((w) => w >= -1e-10 && w <= 1 + 1e-10),
          );
          if (miss < 1e-10) continue;
          const expectations = appearances.map(
            (w, i) =>
              1 - (miss * weights.miss[i] * (1 - upgrade) ** (i + 3)) / w,
          );
          assert(
            expectations[0] < expectations[1] &&
              expectations[1] < expectations[2],
          );
          assert(expectations[2] >= 0.75 - 1e-10);
        }
});

await test("初回技は青2種・緑3種・赤3種で、クロスセッションは緑のみ", () => {
  for (const total of [2, 3, 4] as const) {
    const counts = Array(9).fill(0);
    for (let roll = 0; roll < 100; roll++)
      counts[initialMove(total, roll) - 1]++;
    assert.deepEqual(
      counts,
      [
        [50, 50, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 20, 40, 40, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 30, 35, 35, 0],
      ][total - 2],
    );
  }
});
