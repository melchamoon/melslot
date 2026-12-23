import assert from "node:assert/strict";
import { test } from "node:test";
import { startDebug, stopDebug } from "../src/debug/draw.ts";
import { describe } from "../src/debug/draw-plans.ts";
import { debugPreferences } from "../src/debug/preferences.ts";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import { decideJudge } from "../src/engine/live-judge.ts";
import {
  driveGainCue,
  gainResultSound,
  payoutCue,
} from "../src/engine/sound-cues.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import { leverAccent } from "../src/reveal-timing.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { enterBonus, snapshot } from "./support.ts";

function restore(s: GameState) {
  return readTransfer(writeTransfer(snapshot(s))).s;
}
function lever(s: GameState, role: Flag | "", rate = 0.02) {
  const { bonusResult } = s;
  assert(start(s, role, () => rate));
  return leverAccent(s, bonusResult);
}
function land(s: GameState, sound = "", stopReel = stop) {
  const spin = s.spin;
  assert(spin);
  assert.equal(driveGainCue(s, spin), "");
  for (const i of spin.nav ?? [2, 0, 1]) {
    if (spin.stopped.includes(i)) continue;
    assert(stopReel(s, i));
    assert(!stopReel(s, i));
    assert.equal(leverAccent(s), undefined);
    assert.equal(driveGainCue(s, spin), s.spin ? "" : sound);
  }
  return payoutCue(s, spin);
}

await test("上乗せ効果音は加算なしを除き100枚と300枚で切り替わる", () => {
  assert.deepEqual([0, 99, 100, 299, 300].map(gainResultSound), [
    "",
    "overlayResultSmallB",
    "overlayResultMediumB",
    "overlayResultMediumB",
    "overlayResultLargeB",
  ]);
});

/** The flight has a stage and sounds of its own. */
function fly(s: GameState) {
  while (s.left) {
    assert.equal(lever(s, "bell", 0.5), undefined);
    land(s);
  }
  assert.equal(lever(s, "miss", 0.5), undefined);
  land(s);
  assert.equal(s.mode, "bonus");
}

await test("直撃・確定中と手動BETではサイレンなし。飛行中は舞台の音に任せる", () => {
  let s = initial();
  assert.equal(lever(s, "", 0), undefined);
  assert.equal(s.spin?.role, "middleCherry");
  land(s);
  for (let game = 0; game < 3; game++) {
    assert.equal(s.verdict, null);
    s = restore(s);
    assert.equal(lever(s, "miss"), undefined);
    land(s);
  }
  assert.equal(s.verdict?.kind, "legend");
  assert.equal(lever(s, "common"), "jackpot");
  assert.equal(land(s), "bell");
  assert.equal(s.legend?.total, 0);
  s = restore(s);
  assert(maxBet(s));
  assert.equal(leverAccent(s), undefined);
  assert.equal(lever(s, "miss"), "judgeStart");
  land(s);
  s = restore(s);
  assert(decideJudge(s, () => assert.fail("DUAL DRIVEの再抽選")));
  assert.equal(lever(s, "replay"), undefined);
  assert(!start(s));
  s = restore(s);
  assert.equal(leverAccent(s), undefined);
  assert(stop(s, 2));
  assert(stop(s, 0));
  s = restore(s);
  land(s);
  assert.equal(s.legend?.gains, 1);
  assert.equal(lever(s, "miss"), undefined);
  land(s);
  assert.equal(s.legend?.gains, 2);
});

await test("途中からのデバッグでも初回・最後の1GとDUAL BONUS中の1回分を区別", () => {
  const s = initial();
  const details = describe("legend", { left: "1" }).data;
  const prefs = debugPreferences({ debug: { force: "legend", details } });
  assert(startDebug(s, prefs, () => 0.5));
  land(s, "", (state, index) => stopDebug(state, prefs, index));
  assert.equal(lever(s, "common"), "jackpot");
  land(s);
  assert.equal(s.left, 1);
  assert.equal(lever(s, "miss"), "judgeStart");
  land(s);
  assert(decideJudge(s));
  assert.equal(lever(s, "strong"), undefined);
  assert.equal(land(s), "strongSession");
  assert.equal(s.legend?.gains, 1);
  fly(s);
  for (const [role, rate, amount, cue] of [
    ["bell", 0.25, 0, ""],
    ["cherry", 0, 30, "overlayResultSmallB"],
    ["melon", 0.625, 50, "overlayResultSmallB"],
    ["cherry", 0.875, 100, "overlayResultMediumB"],
    ["strong", 0.5, 300, "overlayResultLargeB"],
    ["middleCherry", 0.1, 500, "overlayResultLargeB"],
    ["replay", 0.2, 0, ""],
  ] as const) {
    assert.equal(lever(s, role, rate), undefined);
    land(s, cue);
    assert.equal(s.legend?.value, amount);
  }
});

await test("再演・フィナーレ経由も、それぞれリザルト→確定→開始レバーの順で一度だけ", () => {
  for (const finale of [false, true]) {
    let s = initial();
    if (finale) {
      // A long W payout covers the JUDGE levers and reaches the finale.
      enterBonus(s, "double");
      s.left = 3030;
    } else {
      assert.equal(lever(s, "legend", 0.01), undefined);
      land(s);
      assert.equal(lever(s, "miss"), "jackpot");
      land(s);
      assert.equal(lever(s, "miss"), "judgeStart");
      land(s);
      assert(decideJudge(s));
      fly(s);
    }
    while (s.mode === "bonus" && s.left > 15) {
      lever(s, "bell");
      land(s);
    }
    assert.equal(s.mode, "bonus");
    assert.equal(lever(s, "bell", 0.01), undefined);
    land(s);
    assert(s.bonusResult);
    assert.equal(s.lastClip, finale ? "finale" : "legend");
    if (finale) {
      for (let i = 0; i < 10; i++) {
        assert.equal(lever(s, "miss"), undefined);
        land(s);
      }
    }
    s = restore(s);
    assert.equal(lever(s, "miss"), "jackpot");
    land(s);
    s = restore(s);
    assert.equal(s.legend?.total, 0);
    assert.equal(lever(s, "miss"), "judgeStart");
    land(s);
    s = restore(s);
    assert(decideJudge(s, () => assert.fail("DUAL DRIVEの再抽選")));
    assert.equal(lever(s, "common"), undefined);
    land(s);
    assert.equal(lever(s, "common"), undefined);
  }
});
