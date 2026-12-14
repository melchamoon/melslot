import assert from "node:assert/strict";
import test from "node:test";
import { initial, start, stop } from "../src/engine/game.ts";
import type {
  GameState,
  Hold,
  HoldStory,
  Instrument,
} from "../src/engine/types.ts";
import { beforeSettlement, holdScene } from "../src/scene-view.ts";
import { lastShot, storyShot } from "../src/st-shot.ts";
import { storyFrame, storyLine } from "../src/st-story.ts";

const stories = ["count", "answer", "unison"] as const;
const sections = { intro: 20, main: 50, st: 10 };

function run(
  phase: keyof typeof sections,
  story: HoldStory,
  track: Instrument,
  total: NonNullable<Hold["total"]>,
  win: boolean,
) {
  const s: GameState = {
    ...initial(),
    mode: "rush",
    phase,
    track,
    left: sections[phase],
    hold: {
      total,
      left: total,
      part: -1,
      story,
      prize: "",
      pending: true,
      ...(win ? { right: { floor: "bonus" } } : {}),
      ...(total === 6 ? { peak: 5 } : {}),
    },
  };
  const shots = [];
  for (let turn = 1; turn <= total; turn++) {
    assert(start(s, "miss", () => 0.98));
    for (let n = 0; n <= 3; n++) {
      const before = n === 3 ? beforeSettlement(s) : undefined;
      if (n) assert(stop(s, [2, 0, 1][n - 1]));
      if (before) holdScene(s, before);
      const frame = storyFrame(s, false);
      assert(frame);
      const shot = storyShot(frame, n);
      if (turn === total) assert.equal(shot, undefined);
      else assert(shot);
      assert.equal(frame.level, Math.min(total - 1, turn));
      const line = storyLine(s);
      if (turn === total && n === 3) {
        assert.equal(frame.step, "suspense");
        assert.equal(line, undefined);
      } else {
        assert(line);
        assert(line.text.length <= 15);
        assert.doesNotMatch(
          line.text,
          /チャンス|期待度|ボーナス|確定|成功|失敗|[0-9]/u,
        );
        if (shot?.close && shot.close !== "duo")
          assert.equal(shot.close, line.speaker === "N" ? "string" : "drum");
      }
      shots.push({ shot, line });
    }
  }
  assert.equal(s.verdict?.won, win);
  return shots;
}

for (const story of stories) {
  await test(
    story + "の映像と掛け合いは同じ区間・演目・公開段階で当否に依存しない",
    () => {
      for (const phase of ["intro", "main", "st"] as const) {
        for (const total of [2, 3, 4, 5] as const) {
          const drum = run(phase, story, "drum", total, true);
          const guitar = run(phase, story, "guitar", total, true);
          assert.deepEqual(drum, run(phase, story, "drum", total, false));
          assert.deepEqual(guitar, run(phase, story, "guitar", total, false));
          assert.deepEqual(
            drum.map((c) => c.shot),
            guitar.map((c) => c.shot),
          );
          assert.notDeepEqual(
            drum.map((c) => c.line),
            guitar.map((c) => c.line),
          );
          assert.equal(
            drum.filter((c) => c.shot?.close).length,
            (total - 1) * { count: 1, answer: 2, unison: 3 }[story],
          );
        }
      }
    },
  );
}

await test("停電は光の波、アドリブは切り返し、ユニゾンは同時カット。Vや結果に重ねない", () => {
  const encounters = [
    ["search", "knock", "drum", "knock"],
    ["strum", "string", "drum", "strum"],
    ["cross", "drum", "string", "duo"],
  ];
  for (const [index, story] of stories.entries()) {
    const first = [0, 1, 2, 3].map((count) => {
      const shot = storyShot({ story, step: 1 }, count);
      return shot?.close ?? shot?.light;
    });
    assert.deepEqual(first, encounters[index]);
    for (const step of ["v", "win", "miss"] as const)
      for (const n of [0, 1, 2, 3])
        assert.equal(storyShot({ story, step }, n), undefined);
    assert.equal(storyShot({ story, step: "suspense" }, 0), undefined);
    assert.equal(storyShot({ story, step: "final" }, 3), undefined);
  }
});

await test("決着の差し込みは有効な第1停止だけ。赤で外れ、差し込みなしで成功も可能", () => {
  for (const story of stories)
    for (const cut of ["none", "normal", "red"] as const)
      for (const first of [0, 1, 2]) {
        const s = initial();
        s.mode = "rush";
        s.phase = "main";
        s.left = 6;
        s.hold = {
          cut,
          story,
          total: 4,
          left: 1,
          part: -1,
          prize: "",
          pending: true,
          ...(cut === "none" ? { right: { floor: "bonus" } } : {}),
        };
        assert(start(s, "miss", () => 0.98));
        assert.equal(lastShot(s, false, false), undefined);
        assert(stop(s, first));
        const shot = lastShot(s, false, false);
        if (cut === "none") assert.equal(shot, undefined);
        else {
          assert.equal(shot?.cut, cut);
          assert.equal(shot?.still, false);
          assert.equal(
            lastShot({ ...s, moviesMode: "major" }, false, false)?.still,
            true,
          );
          assert.equal(lastShot(s, false, true)?.still, true);
        }
        assert.equal(lastShot(s, true, false), undefined);
        assert.equal(
          lastShot({ ...s, moviesMode: "off" }, false, false),
          undefined,
        );
        assert(stop(s, (first + 1) % 3));
        assert.equal(lastShot(s, false, false), undefined);
        assert(stop(s, (first + 2) % 3));
        assert.equal(lastShot(s, false, false), undefined);
        assert.equal(s.verdict?.won, cut === "none");
      }
});

await test("虹は話者の側を照らし、第3停止で両側に。決着の差し込みや目元の帯を重ねない", () => {
  for (const story of stories)
    for (const track of ["drum", "guitar"] as const)
      for (const phase of ["intro", "main", "st"] as const) {
        const takes = run(phase, story, track, 6, true);
        for (const { shot } of takes.slice(0, 16))
          assert.notEqual(shot?.light, "prism");
        for (const [n, { shot, line }] of takes.slice(16, 20).entries()) {
          assert(line);
          assert.equal(shot?.light, "prism");
          assert.equal(shot?.close, undefined);
          assert.equal(
            shot?.side,
            n === 3 ? "both" : line.speaker === "M" ? "left" : "right",
          );
          assert(shot.duration > 0);
        }
        for (const { shot } of takes.slice(20)) assert.equal(shot, undefined);
      }
});
