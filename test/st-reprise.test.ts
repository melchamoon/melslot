import assert from "node:assert/strict";
import test from "node:test";
import { initial, start, stop } from "../src/engine/game.ts";
import { rightFor } from "../src/engine/judge-right.ts";
import type {
  GameState,
  Hold,
  HoldStory,
  Instrument,
} from "../src/engine/types.ts";
import { expressionFor } from "../src/expression.ts";
import { playLine } from "../src/play-lines.ts";
import { questionCut } from "../src/question-cut.ts";
import { beforeSettlement, holdScene } from "../src/scene-view.ts";
import { closeUpTime, storyShot } from "../src/st-shot.ts";
import { stories, storyFrame, storyLine } from "../src/st-story.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { snapshot } from "./support.ts";

const sections = [
  ["intro", false, 20],
  ["main", false, 50],
  ["st", false, 10],
  ["main", true, 50],
  ["st", true, 10],
] as const;
const reload = (s: GameState) => readTransfer(writeTransfer(snapshot(s))).s;

function play(
  [phase, upper, left]: (typeof sections)[number],
  track: Instrument,
  story: HoldStory,
  total: NonNullable<Hold["total"]>,
  outcome: "miss" | "pending" | "v",
) {
  const s: GameState = {
    ...initial(),
    mode: "rush",
    phase,
    upper,
    left,
    track,
  };
  s.hold = {
    part: -1,
    story,
    total,
    left: total,
    pending: true,
    prize: "",
    ...(outcome !== "miss" ? { right: rightFor(s) } : {}),
    ...(total === 6 ? { peak: 5 } : {}),
    ...(outcome === "v" ? { guaranteed: true } : {}),
  };
  assert.equal(storyLine(s), undefined);
  const sequence: { text: string; speaker: "M" | "N"; duration: number }[] = [];
  for (let turn = 1; turn <= total; turn++) {
    assert(start(s, "miss", () => 0.98));
    const final = turn === total;
    for (let n = 0; n <= 3; n++) {
      const before = n === 3 ? beforeSettlement(s) : undefined;
      if (n) assert(stop(s, [1, 2, 0][n - 1]));
      if (before) holdScene(s, before);
      const frame = storyFrame(s, false);
      assert(frame);
      assert.equal(frame.level, Math.min(turn, total - 1));
      const restored = reload(s);
      assert.deepEqual(storyFrame(restored, false), frame);
      const line = storyLine(s);
      assert.deepEqual(storyLine(restored), line);
      if (final && n === 3) {
        assert.equal(frame.step, "suspense");
        assert.equal(line, undefined);
        assert.equal(
          questionCut(restored.scene).line,
          outcome === "v" ? "最高の一音を、今！" : stories[story].question,
        );
        continue;
      }
      assert(line);
      assert.equal(playLine(s).text, line.text);
      assert.equal(playLine({ ...s, subtitles: "off" }).text, "");
      assert.doesNotMatch(
        line.text,
        /[0-9０-９]|期待度|チャンス|確定|成功|失敗|逆回転|ボーナス|セッション目/u,
      );
      const shot = storyShot(frame, n);
      if (final) assert.equal(shot, undefined);
      else assert(shot);
      if (shot?.close && shot.close !== "duo")
        assert.equal(shot.close, line.speaker === "M" ? "drum" : "string");
      if (n === 0 || n === 2)
        sequence.push({
          ...line,
          duration: shot ? closeUpTime(shot, line.text) : 0,
        });
      else assert.equal(line.text, sequence.at(-1)?.text);
    }
  }
  assert.equal(s.verdict?.won, outcome !== "miss");
  return sequence;
}

for (const story of ["count", "answer", "unison"] as const)
  await test(
    stories[story].title +
      "の各区間と両パートで、短縮・当落・復元によらず同じ話者とカットを保つ",
    () => {
      const openings = new Set<string>();
      const crescendos = new Set<string>();
      const endings = new Set<string>();
      for (const section of sections) {
        for (const track of ["drum", "guitar"] as const) {
          const full = play(section, track, story, 6, "pending");
          if (story === "unison")
            assert.deepEqual(play(section, track, story, 6, "v"), full);
          openings.add(full[0].text);
          crescendos.add(full[8].text);
          crescendos.add(full[9].text);
          endings.add(full[10].text);
          const lines = full.map((cue) => cue.text);
          assert.equal(new Set(lines).size, 12);
          assert(lines.slice(8, 10).every((words) => words.length <= 13));
          if (section[0] !== "intro") {
            assert(lines.every((words) => words.length <= 13));
            assert(new Set(lines.map(expressionFor)).size >= 3);
          }
          for (const total of [2, 3, 4, 5] as const) {
            const expected = [
              ...full.slice(0, (total - 1) * 2),
              ...full.slice(-2),
            ];
            for (const outcome of ["miss", "pending"] as const) {
              assert.deepEqual(
                play(section, track, story, total, outcome),
                expected,
              );
            }
          }
        }
      }
      assert.equal(openings.size, 10);
      assert.equal(crescendos.size, 20);
      assert.equal(endings.size, 10);
    },
  );

await test("独白の余韻と短い返事だけで間を変え、二人の目線や照明の長さは保つ", () => {
  const solo = storyShot({ story: "answer", step: 1 }, 1)!;
  assert.equal(closeUpTime(solo, "まだ弾けそう？"), solo.duration);
  assert.equal(closeUpTime(solo, "そばにいるよ。"), solo.duration + 50);
  assert.equal(closeUpTime(solo, "まだ聞こえる…"), solo.duration + 120);
  assert.equal(closeUpTime(solo, "返すよ！"), solo.duration - 60);
  for (const n of [0, 3]) {
    const paired = storyShot({ story: "unison", step: 1 }, n)!;
    assert.equal(closeUpTime(paired, "息を吸って…"), paired.duration);
  }
});
