import assert from "node:assert/strict";
import { test } from "node:test";
import { buttonAction } from "../src/controls.ts";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import {
  awaitsJudge,
  decideJudge,
  openJudge,
} from "../src/engine/live-judge.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import { judgeBeat } from "../src/judge-beat.ts";
import { judgeFrame } from "../src/judge-frame.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { musicPlan } from "../src/zone-music.ts";
import { dice, snapshot } from "./support.ts";

const reload = (s: GameState) => readTransfer(writeTransfer(snapshot(s))).s;
function play(s: GameState, flag: Flag) {
  assert(start(s, flag, () => 0.98));
  for (const reel of s.spin?.nav ?? [0, 1, 2]) assert(stop(s, reel));
}
const spent = (s: GameState) => [s.games, s.coins, s.totalIn, s.totalOut, s.loan, s.replay, s.left, s.bonusProgress?.games]; // prettier-ignore

await test("確定画面の次のレバーは、メダルもゲーム数も使わずにLIVE JUDGEを開く", () => {
  for (const [flag, last] of [
    ["judge", "miss"],
    ["judge", "replay"],
    ["legend", "miss"],
    ["legend", "replay"],
  ] as const) {
    let s = initial();
    play(s, flag);
    assert(!openJudge(s));
    assert(start(s, last, () => 0.98));
    assert(!openJudge(s) && !awaitsJudge(s));
    for (const reel of s.spin?.nav ?? [0, 1, 2]) assert(stop(s, reel));
    s = reload(s);
    const before = spent(s);
    assert.equal(buttonAction(s, { movie: false }), "open");
    assert(!maxBet(s));
    assert(!start(s, "miss", () => 0.98));
    assert(!decideJudge(s, () => 0.98));
    assert(openJudge(s));
    assert(!openJudge(s));
    assert.equal(s.judge?.step, "ready");
    assert.equal(s.judge.drive, flag === "legend" || undefined);
    assert.equal(s.bonusNotice, null);
    assert.deepEqual(spent(s), before);
    s = reload(s);
    // The cover with the call is the same for every outcome.
    const frame = judgeFrame(s, false, false);
    assert.deepEqual(judgeBeat(frame), { cut: "call" });
    assert.equal(frame?.title, "LIVE JUDGE");
    assert.equal(buttonAction(s, { movie: false }), "judge");
    assert(decideJudge(s, dice(7)));
    assert.equal(s.replay, last === "replay");
    assert(start(reload(s), "miss", dice(8)));
  }
});

await test("確定画面の曲はDUAL DRIVEでも同じで、LIVE JUDGEが始まると止まる", () => {
  for (const flag of ["judge", "legend"] as const) {
    const s = initial();
    play(s, flag);
    assert(start(s, "miss", () => 0.98));
    assert.equal(musicPlan(s).mode, "judgeIntro");
    for (const reel of s.spin?.nav ?? [0, 1, 2]) assert(stop(s, reel));
    assert.equal(musicPlan(reload(s)).mode, "judgeIntro");
    assert(openJudge(s));
    assert.notEqual(musicPlan(s).mode, "judgeIntro");
  }
});
