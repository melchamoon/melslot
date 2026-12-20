import assert from "node:assert/strict";
import test from "node:test";
import { initial, start, stop, maxBet } from "../src/engine/game.ts";
import { withStory, moves, isMove } from "../src/engine/hold-story.ts";
import {
  chargeValue,
  storyFrame,
  storyTitle,
  storyCue,
  storyMove,
  type StoryFrame,
} from "../src/st-story.ts";
import { storyStopCut } from "../src/engine/sound-cues.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import type { GameState } from "../src/engine/types.ts";
import { snapshot } from "./support.ts";
const reload = (s: GameState) => readTransfer(writeTransfer(snapshot(s))).s;
await test("3区間で各操作の絵と枠を復元、判定Gは枠色を引き継ぎBETでも維持", () => {
  for (const phase of ["intro", "main", "st"] as const)
    for (const total of [2, 3, 4] as const)
      for (let move = 1; move <= 8; move++) {
        if (total !== (move <= 2 ? 2 : move <= 5 ? 3 : 4)) continue;
        assert(isMove(move));
        const s: GameState = { ...initial(), mode: "rush", phase, left: 5 };
        s.hold = withStory(s, { total, left: total, part: 1, move, peak: 4 });
        const expected = total === 4 ? [1, 3, 4] : total === 3 ? [1, 3] : [1];
        for (let g = 0; g < total; g++) {
          assert(start(s, "miss", () => 0.99));
          const attack = g === total - 1;
          assert.equal(
            storyCue(s),
            attack ? "rapidStop" : g ? "overlayIntroAOne" : "",
          );
          for (let i = 0; i <= 3; i++) {
            if (i) assert(stop(s, [2, 0, 1][i - 1]));
            assert.equal(
              storyStopCut(s, () => 0)?.sound,
              attack && i === 1 ? "hotCut" : undefined,
            );
            const f = storyFrame(s, false)!;
            assert.deepEqual(storyFrame(reload(s), false), f);
            assert.equal(s.left, 5);
            if (attack) {
              assert.equal(f.move, move);
              assert.equal(f.level, expected.at(-1));
              assert.equal(storyTitle(f), moves[move - 1]);
              assert.equal(f.step, i === 3 ? "suspense" : "final");
            } else {
              assert.equal(f.cut, [1, 6, 12][g]);
              assert.equal(storyTitle(f), "HOLD");
              assert.equal(f.level, expected[g]);
            }
          }
          const before = storyFrame(s, false);
          assert(maxBet(s));
          assert.deepEqual(storyFrame(s, false), before);
        }
      }
});

await test("緑止まりは青→緑、赤まで続く場合は青→緑→赤", () => {
  for (const [peak, levels] of [
    [3, [1, 3]],
    [4, [1, 3, 4]],
  ] as const) {
    const s: GameState = { ...initial(), mode: "rush", phase: "main", left: 5 };
    s.hold = withStory(s, {
      part: 1,
      total: 4,
      left: 4,
      right: { floor: "bonus" },
      peak,
    });
    for (const level of levels) {
      assert(start(s, "miss", () => 0.99));
      assert.equal(storyFrame(s, false)?.level, level);
      for (const reel of [0, 1, 2]) {
        assert(stop(s, reel));
        assert.equal(storyFrame(s, false)?.level, level);
      }
    }
  }
});

await test("全9技の配色・二段の分割・復活時の技名・第三停止までの表示維持", () => {
  const rows = [
    ["轟音", "ドラムラッシュ", 0],
    ["閃光", "ギターソロ", 0],
    ["クロス", "セッション", 0],
    ["雷鳴", "ツーバス", 0],
    ["紅蓮", "ストローク", 0],
    ["ツイン", "インパクト", 1],
    ["流星", "スティック", 1],
    ["天空", "ハーモニクス", 1],
    ["アルティメット", "ユニゾン", 2],
  ] as const;
  for (const [i, [top, bottom, face]] of rows.entries()) {
    const move = i + 1;
    assert(isMove(move));
    for (const pursuit of [undefined, true] as const) {
      const frame: StoryFrame = {
        story: "unison",
        step: "final",
        level: 0,
        move,
        pursuit,
        stops: 0,
      } as const;
      assert.deepEqual(storyMove(frame), {
        title: top + bottom,
        split: top.length,
        face,
      });
      assert.equal(storyTitle(frame), moves[i]);
      for (const stops of [1, 2, 3]) {
        assert.deepEqual(storyMove({ ...frame, stops }), storyMove(frame));
        assert.equal(storyTitle({ ...frame, stops }), moves[i]);
      }
    }
  }
});

await test("どの初回色からも復活は虹のアルティメットユニゾン", () => {
  for (const peak of [1, 3, 4] as const) {
    let s: GameState = { ...initial(), mode: "rush", phase: "main", left: 5 };
    s.hold = withStory(s, {
      part: 1,
      total: 4,
      left: 1,
      peak,
      move: 4,
      right: { floor: "bonus" },
      revival: "win",
    });
    const raised = 5;
    for (const level of [peak, 0, raised]) {
      assert(start(s, "miss", () => 0.99));
      for (const reel of [0, 1, 2]) {
        s = reload(s);
        assert.equal(storyFrame(s, false)?.level, level);
        assert(stop(s, reel));
      }
      s = reload(s);
      if (level) assert.equal(storyFrame(s, false)?.level, level);
    }
    assert.equal(s.verdict?.move, 9);
  }
});

await test("チャージは0から開始し、各停止で1〜4増加して予定色内に収まる", () => {
  for (const step of [1, 2, 3]) {
    const seen = new Set<number>();
    for (let game = 0; game < 1000; game++) {
      let value = chargeValue(game, step, 0);
      assert.equal(value, [0, 9, 17][step - 1]);
      for (let stops = 1; stops <= 3; stops++) {
        const next = chargeValue(game, step, stops);
        seen.add(next - value);
        value = next;
      }
      assert(value >= (step - 1) * 8 + 4 && value <= step * 8);
    }
    assert.deepEqual(
      [...seen].sort((a, b) => a - b),
      [1, 2, 3, 4],
    );
  }
});
