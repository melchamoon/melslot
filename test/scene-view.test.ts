import { nextSceneCut, sceneStage } from "../src/scene-stage.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { initial, start, stop, maxBet } from "../src/engine/game.ts";
import { sealRecord } from "../src/save-codec.ts";
import { key, restore } from "../src/storage.ts";
import { snapshot } from "./support.ts";
import {
  beforeSettlement,
  holdScene,
  displayedScene,
} from "../src/scene-view.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import { musicPlan, sceneMusic } from "../src/zone-music.ts";

function finish(s: GameState, flag: Flag) {
  assert(start(s, flag, () => 0.94));
  assert(stop(s, 0));
  assert(stop(s, 1));
  const before = beforeSettlement(s);
  assert(stop(s, 2));
  holdScene(s, before);
}
function reload(s: GameState) {
  const saved = restore({
    getItem(k) {
      return k === key
        ? sealRecord(JSON.stringify(snapshot(s)), "save", true)
        : null;
    },
  });
  assert(saved);
  return saved.s;
}

await test("第3停止の集計と表示を分ける。再描画と再読込で履歴やメーターを二重に引かない", () => {
  for (const flag of ["cz", "at", "legend"] as const) {
    const s = initial();
    const beforeMusic = musicPlan(s);
    finish(s, flag);
    assert(s.verdict?.won);
    assert(s.history.length > 0);
    assert(maxBet(s));
    const stored = structuredClone(s);
    for (const state of [s, reload(s)]) {
      const view = displayedScene(state);
      assert.equal(view.mode, "normal");
      assert.deepEqual(sceneMusic(view), beforeMusic);
      assert.deepEqual(musicPlan(state), beforeMusic);
      assert.equal(view.at + view.cz + view.hits + view.top + view.legends, 0);
      assert.equal(view.live, null);
      assert.equal(view.meters[1]?.games, 0);
      assert.equal(view.history.length, 0);
      assert.equal(view.games, 1);
      assert.equal(view.coins, stored.coins);
      assert.equal(view.lastClip, "");
      assert.equal(state.meters[1]?.games, 1);
    }
    assert.deepEqual(s, stored);
  }
});
await test("確定前の画面のフィナーレ回数を復元する", () => {
  const s = initial();
  s.finales = 3;
  finish(s, "cz");
  const previous = s.scene?.readout;
  assert(previous);
  s.finales++;
  const clean = reload(s);
  assert.equal(displayedScene(clean).finales, 3);
  assert(clean.scene?.readout);
  assert.equal(clean.finales, 4);
});

await test("読込時に壊れた旧画面を捨てても、当選と支払いと当該ゲームを守る", () => {
  const s = initial();
  finish(s, "legend");
  assert(s.scene?.readout);
  s.scene.readout.meter.games = -1;
  const clean = reload(s);
  assert(!clean.scene);
  assert.deepEqual(clean.verdict, s.verdict);
  assert.equal(clean.coins, s.coins);
  assert.equal(clean.hits, 1);
  assert(start(clean, "miss", () => 0.94));
  const restored = reload(clean);
  assert.equal(restored.coins, clean.coins);
  assert.deepEqual(restored.spin, clean.spin);
  assert(!restored.scene);
  assert(!restored.verdict);
});
await test("日常の滞在を終えた第3停止では場面を複製せず、次のレバーまで同じ背景", () => {
  const s = initial({ place: "night", remaining: 1, pending: false });
  s.games = s.since = 9;
  finish(s, "common");
  const restored = reload(s);
  assert(!restored.scene);
  assert.equal(displayedScene(restored).daily.place, "night");
  assert.equal(restored.daily.pending, true);
  assert.equal(restored.since, 10);
  assert.equal(restored.games, 10);
  assert.equal(displayedScene(restored).meters[1]?.games, 1);
});

await test("場面転換は描画済みの場所と、失敗から練習へ続くかで選ぶ", () => {
  const s = initial();
  const old = sceneStage(s);
  s.daily = {
    place: old.location === "arcade" ? "night" : "arcade",
    remaining: 40,
    pending: false,
  };
  assert.equal(nextSceneCut(s, old, false, false), "place");
  assert.equal(nextSceneCut(s, old, true, false), "return");
  assert.equal(nextSceneCut(s, sceneStage(s), true, false), "return");
  s.cue = {
    track: "drum",
    left: 8,
    prize: "",
    course: { target: 8, marks: [], route: "short" },
  };
  assert.equal(nextSceneCut(s, old, false, false), "practice");
  assert.equal(nextSceneCut(s, sceneStage(s), false, true), "retry");
  assert.equal(nextSceneCut(s, sceneStage(s), true, false), "return");
});

await test("復活技のレバーでは失敗画面を重ね直さない", () => {
  const s: GameState = { ...initial(), mode: "rush", phase: "main", left: 5 };
  const old = sceneStage(s);
  assert.equal(nextSceneCut(s, old, true, false), "return");
  for (const move of [7, 8, 9] as const) {
    s.hold = { part: 1, total: 2, left: 1, move, pursuit: true };
    assert.equal(nextSceneCut(s, old, true, false), undefined);
  }
});
