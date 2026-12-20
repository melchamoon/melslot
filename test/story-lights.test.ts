import test from "node:test";
import assert from "node:assert/strict";
import { sampleStories, sections } from "../tools/story-rates.ts";
import { rushDraw } from "../src/engine/rush.ts";
import { initial } from "../src/engine/game.ts";
import { validStory } from "../src/engine/hold-story.ts";
await test("通常と上位の各区間を合算し、初回通常50%・復活約1/3・復活と初回赤カットインの期待度は各75%。初回技は8種のみ", () => {
  let retry = 0,
    won = 0,
    normal = 0,
    normalWins = 0,
    red = 0,
    redWins = 0;
  for (const section of sections) {
    const { all } = sampleStories(section, 1, 3000, 0x12345678);
    assert(all.ultimate > 0);
    assert.equal(all.cuts[0][8], null);
    assert(all.cuts[0].slice(0, 8).every((n) => n !== null));
    assert.equal(all.expectation.length, 4);
    assert(all.expectation[3] !== null && all.expectation[3] < 100);
    assert.deepEqual(
      all.expectation,
      [...all.expectation].sort((a, b) => Number(a) - Number(b)),
    );
    normal += all.normalCuts;
    normalWins += all.normalWins;
    assert(all.noCutWin !== null && all.noCutWin > 0 && all.noCutWin < 50);
    red += all.red;
    redWins += all.redWins;
    retry += all.revival!;
    won += all.revival! * all.revivalWin!;
  }
  assert(Math.abs(retry / sections.length - 100 / 3) < 2);
  assert(Math.abs(won / retry - 75) < 2);
  assert(Math.abs(normalWins / normal - 0.5) < 0.03);
  assert(Math.abs(redWins / red - 0.75) < 0.03);
});
await test("失敗予定のゲームに演出抽選はなく、当選権を書き換える", () => {
  const s = initial();
  s.mode = "rush";
  s.phase = "main";
  for (const planned of [true, undefined] as const) {
    s.rematch = { part: 1, story: "answer", planned };
    assert.equal(rushDraw(s, "miss", () => assert.fail())?.pursuit, planned);
    assert.equal(rushDraw(s, "strong", () => 0)?.pursuit, true);
  }
  const h = { part: 1, story: "unison", left: 1, total: 2, move: 9 } as const;
  assert(!validStory({ ...h, right: { floor: "bonus" } }));
  assert(!validStory({ ...h, pursuit: true }));
  assert(validStory({ ...h, right: { floor: "bonus" }, pursuit: true }));
});
