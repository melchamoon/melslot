import test from "node:test";
import assert from "node:assert/strict";
import { initial, start, stop } from "../src/engine/game.ts";
import type { Hold, HoldStory } from "../src/engine/types.ts";
import { playLine } from "../src/play-lines.ts";
import { stories, storyLine, storyTurn } from "../src/st-story.ts";

function script(
  story: HoldStory,
  total: NonNullable<Hold["total"]>,
  prize: Hold["prize"],
) {
  const s = initial();
  s.mode = "rush";
  s.phase = "st";
  s.left = 10;
  s.hold = { story, total, left: total, prize, part: -1 };
  assert.equal(storyTurn(s)?.beat, 0);
  assert.equal(storyLine(s), undefined);
  const lines: string[] = [];
  for (let i = 1; i <= total; i++) {
    assert(start(s, "miss", () => 0.98));
    const beat = storyTurn(s);
    assert.equal(beat?.beat, i);
    assert.equal(beat?.final, i === total);
    const lead = playLine(s);
    assert(lead.text);
    assert.equal(playLine({ ...s, subtitles: "off" }).text, "");
    stop(s, 2);
    assert.deepEqual(playLine(s), lead);
    stop(s, 0);
    const reply = playLine(s);
    assert(reply.text);
    assert.notEqual(lead.speaker, reply.speaker);
    assert.deepEqual(playLine(structuredClone(s)), reply);
    lines.push(lead.text, reply.text);
    stop(s, 1);
    if (i !== total) assert.deepEqual(playLine(s), reply);
  }
  assert.equal(s.verdict?.story, story);
  assert.equal(s.verdict?.won, !!prize);
  assert.equal(new Set(lines).size, total * 2);
  return lines;
}

for (const story of ["count", "answer", "unison"] as const) {
  await test(
    stories[story].title + "はどの長さでも結末を伏せ、各Gに異なる一往復がある",
    () => {
      const long = script(story, 5, "");
      for (const total of [2, 3, 4, 5] as const) {
        const lines = script(story, total, "bonus");
        assert.deepEqual(script(story, total, ""), lines);
        assert.deepEqual(lines.slice(0, -2), long.slice(0, total * 2 - 2));
        assert.deepEqual(lines.slice(-2), long.slice(-2));
      }
    },
  );
}
await test("ST外の通常HOLDでは物語の台詞を流さない", () => {
  const s = initial();
  s.mode = "rush";
  s.phase = "main";
  s.hold = { left: 1, part: 1, prize: "bonus" };
  assert(start(s, "miss", () => 0.98));
  assert.equal(storyTurn(s), undefined);
  assert.equal(storyLine(s), undefined);
});
