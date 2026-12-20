import test from "node:test";
import assert from "node:assert/strict";
import { sampleStories, sections } from "../tools/story-rates.ts";
import { chargeCutRates } from "../src/engine/charge-cut.ts";
import { rushDraw } from "../src/engine/rush.ts";
import { initial } from "../src/engine/game.ts";
import { validStory } from "../src/engine/hold-story.ts";
await test("各区間で昇格予告は全体30%・昇格時白50%・赤期待度75%。通常と上位の各区間を合算し、初回通常50%・当選の約15%が復活・復活確定・初回赤カットイン期待度75%。初回技は8種のみ", () => {
  let normal = 0,
    normalWins = 0,
    red = 0,
    redWins = 0;
  for (const section of sections) {
    const { all, charge } = sampleStories(section, 1, 40000, 0x12345678);
    assert(Math.abs(charge.white / charge.upgrades - 0.5) < 0.015);
    assert(Math.abs((charge.white + charge.red) / charge.stops - 0.3) < 0.01);
    assert(Math.abs(charge.redWins / charge.red - 0.75) < 0.03);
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
    assert(all.noCutWin !== null && all.noCutWin > 0 && all.noCutWin < 50);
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
  const h = { part: 1, story: "unison", left: 1, total: 2, move: 9 } as const;
  assert(!validStory({ ...h, right: { floor: "bonus" } }));
  assert(!validStory({ ...h, pursuit: true }));
  assert(validStory({ ...h, right: { floor: "bonus" }, pursuit: true }));
});

await test("全役で当選が確定する場合は赤予告を出さず白だけを残す", () => {
  const s = initial();
  s.mode = "rush";
  s.phase = "st";
  s.skills.fill(2);
  const rates = chargeCutRates(s);
  assert.equal(rates.red, 0);
  assert(rates.white > 0 && rates.white < 0.3);
});
