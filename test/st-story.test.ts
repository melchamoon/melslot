import assert from "node:assert/strict";
import test from "node:test";
import { initial, start, stop, maxBet } from "../src/engine/game.ts";
import { withStory, moves, isMove } from "../src/engine/hold-story.ts";
import {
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
await test("3区間で各操作の絵と枠を復元、判定Gは技だけを表示しBETでも維持", () => {
  for (const phase of ["intro", "main", "st"] as const)
    for (const total of [2, 3, 4] as const)
      for (let move = 1; move <= 8; move++) {
        assert(isMove(move));
        const s: GameState = { ...initial(), mode: "rush", phase, left: 5 };
        s.hold = withStory(s, { total, left: total, part: 1, move, peak: 4 });
        const expected = total === 4 ? [1, 3, 4] : total === 3 ? [1, 3] : [3];
        for (let g = 0; g < total; g++) {
          assert(start(s, "miss", () => 0.99));
          const attack = g === total - 1;
          assert.equal(storyCue(s), attack ? "moveTitle" : "session");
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
              assert.equal(f.level, 0);
              assert.equal(storyTitle(f), i ? "" : moves[move - 1]);
              assert.equal(f.step, i === 3 ? "suspense" : "final");
            } else {
              assert.equal(f.cut, g * 4 + i + 1);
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

await test("3G目のレバーで緑にも赤にもなる", () => {
  for (const [peak, levels] of [
    [3, [1, 2, 3]],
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

await test("全9技の配色・二段の分割・復活時の技名・停止後の非表示", () => {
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
        assert.equal(storyMove({ ...frame, stops }), undefined);
        assert.equal(storyTitle({ ...frame, stops }), "");
      }
    }
  }
});

await test("旧虹枠の保存データは残りGと当選権を保って緑または赤へ復元する", () => {
  for (const total of [2, 3, 4] as const) {
    const s: GameState = { ...initial(), mode: "rush", phase: "main", left: 5 };
    s.hold = withStory(s, {
      part: 1,
      total,
      left: total,
      right: { floor: "bonus" },
      guaranteed: true,
    });
    assert(start(s, "miss", () => 0.99));
    const peak = total === 4 ? 4 : 3;
    const expected = storyFrame(s, false);
    Reflect.set(s.hold, "peak", 5);
    Reflect.set(s.spin!.rush!.hold!, "peak", 5);
    const restored = reload(s);
    assert.equal(restored.hold?.peak, peak);
    assert.equal(restored.spin?.rush?.hold?.peak, peak);
    assert.deepEqual(storyFrame(restored, false), expected);
    for (let game = 1; game <= total; game++) {
      if (game > 1) assert(start(restored, "miss", () => 0.99));
      const level = storyFrame(restored, false)?.level;
      assert.equal(
        level,
        game === total ? 0 : game === total - 1 ? peak : game === 1 ? 1 : 3,
      );
      for (const reel of [0, 1, 2]) assert(stop(restored, reel));
    }
    assert(restored.verdict?.won);
  }
});
