import assert from "node:assert/strict";
import test from "node:test";
import { initial, start, stop } from "../src/engine/game.ts";
import { beforeSettlement, holdScene } from "../src/scene-view.ts";
import { questionCut } from "../src/question-cut.ts";
import { stories } from "../src/st-story.ts";

await test("通常時は未公開の当選内容を問わず、同じ色・同じ問いを選ぶ", () => {
  const base = questionCut(undefined);
  for (const name of ["cz", "high", "legend", "bonus", "blue"] as const) {
    const game = initial();
    assert(start(game, name, () => 0.96));
    assert(stop(game, 2));
    assert(stop(game, 0));
    const prior = beforeSettlement(game);
    assert(stop(game, 1));
    assert(game.verdict?.won);
    holdScene(game, prior);
    assert.deepEqual(questionCut(game.scene), base);
  }
});

await test("曲の当選先やセッションの未公開の賞と演出の色を分ける", () => {
  const s = initial();
  const known = beforeSettlement(s);
  for (const prize of ["", "cz", "high"] as const) {
    const cue = { track: "drum" as const, left: 1, prize };
    assert.deepEqual(questionCut({ ...known, cue }), {
      motif: "song",
      line: "最後の一音は…!?",
    });
  }
  s.mode = "cz";
  const session = beforeSettlement(s);
  s.high = true;
  const encore = beforeSettlement(s);
  assert.equal(questionCut(session).motif, "session");
  assert.equal(questionCut(encore).motif, "encore");
  assert.equal(questionCut(session).line, questionCut(encore).line);
  s.mode = "extra";
  assert.deepEqual(questionCut(beforeSettlement(s)), {
    motif: "festival",
    line: "響き合うか…!?",
  });
});

await test("STの演目に対応し、公表済みのVだけは問いを結びの台詞に置き換える", () => {
  const prior = beforeSettlement(initial());
  for (const story of ["count", "answer", "unison"] as const) {
    for (const phase of ["intro", "main", "st"] as const) {
      const held = { ...prior, mode: "rush" as const, phase, story };
      assert.deepEqual(questionCut(held), {
        motif: "story",
        line: stories[story].question,
      });
    }
  }
  assert.deepEqual(
    questionCut({ ...prior, mode: "rush", story: "unison", guaranteed: true }),
    { motif: "story", line: "最高の一音を、今！" },
  );
});
