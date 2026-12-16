import assert from "node:assert/strict";
import test from "node:test";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import {
  enteringStory,
  finalCut,
  storyLevel,
} from "../src/engine/hold-story.ts";
import { finalLeverCue } from "../src/engine/sound-cues.ts";
import type { GameState, Hold } from "../src/engine/types.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { snapshot } from "./support.ts";

function open(): Hold {
  return {
    part: 0,
    left: 2,
    total: 2,
    peak: 1,
    onWin: 5,
    story: "count",
    cut: "red",
  };
}

function live(hold: Hold): GameState {
  return { ...initial(), mode: "rush", phase: "main", left: 17, hold };
}

const reload = (s: GameState) => readTransfer(writeTransfer(snapshot(s))).s;

await test("青の判定予定で中段チェリー。追加GのBET・再遊技・上乗せを実役どおり一度ずつ精算", () => {
  for (const [phase, upper, resume] of [
    ["intro", false, 50],
    ["main", false, 16],
    ["main", true, 16],
    ["st", false, 10],
    ["st", true, 10],
  ] as const) {
    let s = live(open());
    s.phase = phase;
    s.upper = upper;
    if (phase === "st") s.left = 7;
    const timer = s.left;
    const roles = [
      "miss",
      "middleCherry",
      "replay",
      "bell",
      "strong",
      "miss",
    ] as const;
    const pays = [0, 2, 0, 15, 1, 0];
    for (const [i, role] of roles.entries()) {
      assert.equal(enteringStory(s), i === 0 ? "count" : undefined);
      assert.equal(s.replay, i === 3);
      if (!s.replay) assert(maxBet(s));
      assert(!maxBet(s));
      s = reload(s);
      assert(start(s, role, () => 0.98));
      assert.equal(!!s.spin?.rush?.final, i === 5);
      assert.equal(finalLeverCue(s), i === 5 ? "buildUp" : "");
      assert.equal(s.hold?.total, i ? 6 : 2);
      assert.equal(s.verdict, null);
      assert.equal(s.hits, 0);
      assert.equal(s.left, timer);
      assert(!start(s, role));
      for (const reel of [2, 0, 1]) {
        s = reload(s);
        assert.equal(storyLevel(s), Math.min(5, i + 1));
        assert.equal(finalCut(s), "none");
        assert(stop(s, reel));
        assert(!stop(s, reel));
      }
      assert.equal(s.games, i + 1);
      assert.equal(s.pay, pays[i]);
      if (i < 5) assert.equal(s.verdict, null);
    }
    assert.equal(s.totalIn, 15);
    assert.equal(s.totalOut, 18);
    assert.equal(s.coins, 503);
    assert.equal(s.hits, 1);
    assert.equal(s.resume, resume);
    assert.equal(s.judge?.floor, "double");
    assert(s.judge?.middle);
    assert.equal(s.judge.boost, 1);
    assert.equal(s.upperTicket, !upper);
    assert.equal(s.points, 1000);
    assert.equal(s.verdict?.kind, "judge");
  }
});

await test("虹の先出しや、未確定の延長だけを書き込んだ保存は復元しない", () => {
  const h = open();
  assert.throws(() => reload(live({ ...h, total: 6, left: 6 })));
  assert.throws(() => reload(live({ ...h, total: 6, peak: 5 })));
  const s = live(h);
  assert(start(s, "strong"));
  assert(s.spin?.rush?.hold);
  delete s.spin.rush.hold.right;
  assert.throws(() => reload(s));
});
