import assert from "node:assert/strict";
import test from "node:test";
import { initial, start, stop, maxBet } from "../src/engine/game.ts";
import { withStory, moves, isMove } from "../src/engine/hold-story.ts";
import { storyFrame, storyTitle, storyCue } from "../src/st-story.ts";
import { finalLeverCue } from "../src/engine/sound-cues.ts";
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
        let level = 1;
        for (let g = 0; g < total; g++) {
          assert(start(s, "miss", () => 0.99));
          const attack = g === total - 1;
          assert.equal(finalLeverCue(s), attack ? "buildUp" : "");
          assert.equal(storyCue(s), attack ? "" : "session");
          for (let i = 0; i <= 3; i++) {
            if (i) assert(stop(s, [2, 0, 1][i - 1]));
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
              assert(f.level >= level);
              level = f.level;
            }
          }
          const before = storyFrame(s, false);
          assert(maxBet(s));
          assert.deepEqual(storyFrame(s, false), before);
        }
        assert.equal(level, 4);
      }
});
