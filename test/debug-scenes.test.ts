import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { describe } from "../src/debug/draw-plans.ts";
import { categoryOf } from "../src/debug/draw-fields.ts";
import { startDebug, stopDebug } from "../src/debug/draw.ts";
import {
  debugPreferences,
  type DebugPreferences,
} from "../src/debug/preferences.ts";
import {
  highlights,
  needsSceneReset,
  resetForScene,
} from "../src/debug/scenes.ts";
import { boostPhase } from "../src/engine/boost.ts";
import { initial } from "../src/engine/game.ts";
import { enteringStory } from "../src/engine/hold-story.ts";
import { decideJudge, openJudge } from "../src/engine/live-judge.ts";
import { parkDisplay } from "../src/engine/park.ts";
import type { GameState } from "../src/engine/types.ts";
import { leverAccent } from "../src/reveal-timing.ts";
import { nextSceneCut, sceneStage } from "../src/scene-stage.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";

const choices = highlights().flatMap((section) => section.scenes);
const miss = () => 0.98;

function restore(s: GameState, debug: DebugPreferences) {
  const saved = readTransfer(
    writeTransfer({ s, debug, sound: false, levels: {} }),
  );
  assert(saved.debug);
  return { s: saved.s, debug: saved.debug };
}
function finish(s: GameState, debug: DebugPreferences) {
  for (const n of [0, 1, 2])
    if (s.spin && !s.spin.stopped.includes(n)) assert(stopDebug(s, debug, n));
}
function play(s: GameState, prefs: DebugPreferences) {
  assert(startDebug(s, prefs, miss));
  finish(s, prefs);
}
function queued(id: string) {
  const scene = choices.find((entry) => entry.id === id);
  assert(scene, id);
  const { flag, details } = scene;
  const preset = describe(flag, details);
  assert(preset.plan);
  for (const [key, value] of Object.entries(details))
    assert.equal(preset.data[key], value, id + " / " + key);
  const prefs = debugPreferences({
    debug: { force: flag, details: preset.data },
  });
  const save = restore(initial(), prefs);
  assert.deepEqual(save.debug, prefs);
  return save;
}
// These enter the park first and keep their line for the lever after it.
const twoGames = ["park-red", "park-duo"];
await test("全候補が通常の詳細欄に収まり、予約・回転中・精算後に再読込しても1Gだけ消費する", () => {
  assert.equal(new Set(choices.map((c) => c.id)).size, choices.length);
  for (const { id, image, flag } of choices) {
    assert(categoryOf(flag), id);
    assert(existsSync("public/" + image + ".jpg"), id);
    const { s, debug } = queued(id);
    assert(startDebug(s, debug, miss));
    assert(stopDebug(s, debug, 2));
    assert(needsSceneReset(s));
    const mid = restore(s, debug);
    assert.equal(mid.debug.force, twoGames.includes(id) ? "park" : "");
    assert.deepEqual(mid.debug, debug);
    assert.equal(!!mid.debug.details, twoGames.includes(id));
    assert.equal(mid.s.coins, 497);
    finish(mid.s, mid.debug);
    const result = restore(mid.s, mid.debug);
    assert.equal(result.debug.inFlight, undefined);
    assert.equal(result.s.forced, 1);
    assert.equal(result.s.games, 1);
    assert.equal(result.s.totalIn, 3);
  }
});
await test("公園は入った次の最終G、特訓場は二人の会話を経て入場。3曲は2ビート目から最後の結果まで遊べる", () => {
  for (const [id, tone] of [
    ["park-red", "red"],
    ["park-duo", "special"],
  ]) {
    const first = queued(id);
    assert(startDebug(first.s, first.debug, miss));
    assert.equal(first.s.spin?.role, "miss");
    assert.equal(parkDisplay(first.s)?.tone, "normal");
    const { since } = first.s;
    finish(first.s, first.debug);
    // The reservation of the second lever survives a reload between the two.
    const { s, debug } = restore(first.s, first.debug);
    assert.equal(s.park?.left, 1);
    const old = sceneStage(s);
    assert(startDebug(s, debug, miss));
    assert.equal(debug.force, "");
    assert.equal(debug.details, undefined);
    assert.equal(parkDisplay(s)?.tone, tone);
    assert.equal(s.spin?.park?.left, 1);
    assert.equal(s.since, since + 1);
    // Neither the entrance nor its sound plays again under the line.
    assert.equal(nextSceneCut(s, old, false, false), undefined);
    finish(s, debug);
    assert.equal(s.cue?.left, 8);
  }
  for (const [id, third] of [
    ["training-room", "stage"],
    ["training-miss", "miss"],
    ["training-key", "stage"],
  ]) {
    const { s, debug } = queued(id);
    for (const step of ["first", "second", third]) {
      assert(startDebug(s, debug, miss));
      assert.equal(boostPhase(s), step);
      finish(s, debug);
    }
  }
  for (const [id, track] of [
    ["songDrum", "drum"],
    ["songGuitar", "guitar"],
    ["songDuo", "duo"],
  ]) {
    const { s, debug } = queued(id);
    play(s, debug);
    assert.equal(s.cue?.track, track);
    assert.equal(s.cue?.left, 2);
    play(s, debug);
    assert.equal(s.cue?.left, 1);
    play(s, debug);
    assert.equal(s.verdict?.kind, track === "duo" ? "high" : "cz");
  }
});
await test("通常・超・和楽器は次レバーで告知。3区間×3演目は物語の先頭から結果待ちまで", () => {
  for (const id of ["cz", "high", "extra"]) {
    const { s, debug } = queued(id);
    assert(startDebug(s, debug, miss));
    assert.deepEqual(s.spin?.signal, { kind: id });
    assert.equal(s.high, id === "high");
    finish(s, debug);
    assert.equal(s.verdict?.kind, id === "extra" ? "upper" : "opening");
    assert.equal(s.verdict?.won && s.verdict.session?.kind, id);
  }
  for (const [phase, balance] of [
    ["intro", 20],
    ["main", 50],
    ["st", 10],
  ] as const) {
    for (const [story, length] of [
      ["count", 2],
      ["answer", 3],
      ["unison", 4],
    ] as const) {
      const { s, debug } = queued(phase + "-" + story);
      play(s, debug);
      assert.equal(s.phase, phase);
      assert.equal(s.left, balance);
      assert.equal(enteringStory(s), story);
      for (let i = length; i > 0; i--) {
        assert.equal(s.hold?.left, i);
        assert(needsSceneReset(s));
        play(s, debug);
      }
      if (story === "unison") {
        assert(s.rematch?.right);
        play(s, debug);
        assert.equal(s.hold?.move, 9);
        play(s, debug);
      }
      assert.equal(s.verdict?.kind, "judge");
      assert.equal(s.verdict?.story, story);
    }
  }
});
await test("青7は次のレバーから上乗せが始まり、ダブルは200枚に", () => {
  for (const kind of ["blue", "double"]) {
    const { s, debug } = queued("judge-" + kind);
    for (const step of ["win", "win", "ready"]) {
      if (step === "ready") assert(openJudge(s));
      else play(s, debug);
      assert.equal(s.judge?.step, step);
      assert(needsSceneReset(s));
    }
    const selected = debug.judge?.kind;
    assert(selected === "blue" || selected === "double");
    assert(decideJudge(s, miss, selected));
    assert.equal(s.bonusType, kind);
    if (kind === "double") assert.equal(s.left, 200);
    else {
      assert(startDebug(s, debug, miss));
      assert.equal(s.spin?.role, "miss");
      assert.equal(s.spin?.forced, false);
      assert.equal(s.amount?.value, 0);
      // The first game only loads the tubes.
      for (const key of [2, 1, 0]) {
        assert(stopDebug(s, debug, key));
        assert.equal(s.amount?.stock[key].length, 1);
        assert.equal(s.amount?.value, 0);
      }
    }
  }
});
await test("DUAL DRIVEの見どころは確定画、LIVE JUDGE、告知、最初の上乗せの順に進む", () => {
  const { s, debug } = queued("drive");
  function pull() {
    const { bonusResult } = s;
    assert(startDebug(s, debug, miss));
    return leverAccent(s, bonusResult);
  }
  assert.equal(pull(), undefined);
  finish(s, debug);
  assert.equal(s.verdict?.kind, "legend");
  assert.equal(s.left, 10);

  assert.equal(pull(), "jackpot");
  assert.equal(s.bonusNotice?.kind, "legend");
  assert.equal(s.spin?.value, undefined);
  finish(s, debug);
  assert.equal(s.left, 10);
  assert.equal(s.legend?.total, 0);

  const before = [s.games, s.totalIn, s.replay];
  assert(openJudge(s));
  assert.equal(s.judge?.step, "ready");
  assert(decideJudge(s, () => assert.fail("DUAL DRIVEの再抽選")));
  assert.deepEqual([s.games, s.totalIn, s.replay], before);
  assert.equal(s.spin, null);
  assert.equal(pull(), undefined);
  assert(stopDebug(s, debug, 2));
  assert(stopDebug(s, debug, 0));
  assert.equal(s.legend?.gains, 0);
  assert(s.legend.total > 0);
  assert.equal(s.left, 10);
  finish(s, debug);
  assert.equal(s.legend.gains, 1);
  assert(s.legend.total >= 50);
  assert.equal(s.legend.climb?.stage, 2);
  assert.equal(s.left, 9);
  assert.equal(pull(), undefined);
});
await test("見どころへの切り替えで未告知の当選とボーナスをリセットし、振動設定は引き継ぐ", () => {
  const draw = queued("high");
  play(draw.s, draw.debug);
  assert(needsSceneReset(draw.s));
  play(draw.s, draw.debug);
  assert(needsSceneReset(draw.s));
  const next = resetForScene({
    ...draw.s,
    vibrate: true,
    skipParody: true,
  });
  assert(!needsSceneReset(next));
  assert(next.vibrate);
  assert(next.skipParody);
  assert.equal(next.coins, draw.s.coins);
  assert.equal(next.games, draw.s.games);
  assert.deepEqual(next.history, draw.s.history);
  const { debug } = queued("judge-blue");
  play(next, debug);
  assert.equal(next.judge?.step, "win");
});
await test("LIVE JUDGEの判定前に再予約しても復元できる", () => {
  const { s, debug } = queued("judge-blue");
  play(s, debug);
  assert.equal(s.judge?.step, "win");
  const reset = resetForScene(s);
  const saved = restore(reset, debugPreferences()).s;
  assert.equal(saved.hits, s.hits);
  assert.equal(saved.meters[s.setting]?.judging, 0);
  assert.equal(s.meters[s.setting]?.judging, 1);
});
