import assert from "node:assert/strict";
import test from "node:test";
import { initial, start, stop } from "../src/engine/game.ts";
import { overturnCue } from "../src/engine/signal.ts";
import { overturned } from "../src/engine/verdict.ts";
import { leverAccent } from "../src/reveal-timing.ts";
import { gameOnStage } from "../src/st-last.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import { snapshot } from "./support.ts";

function rush(phase: GameState["phase"], left: number): GameState {
  return { ...initial(), mode: "rush", phase, left, track: "drum" };
}
function lever(s: GameState, flag: Flag | "", roll = 0.99) {
  const prior = s.bonusResult;
  assert(start(s, flag, () => roll));
  return leverAccent(s, prior, null);
}
function finish(s: GameState) {
  for (const i of s.spin?.nav ?? [0, 1, 2]) assert(stop(s, i));
}
const reload = (s: GameState) => readTransfer(writeTransfer(snapshot(s))).s;
// A chance role misses inside its display range and opens a losing story.
// Lv.0 lamps outside the final ST show only 70% of the rolls.
function lose(s: GameState) {
  lever(s, "chance", s.phase === "st" ? 0.99 : 0.5);
  finish(s);
  assert(s.hold && !s.hold.right);
  while (s.hold) {
    lever(s, "miss");
    finish(s);
  }
  assert.equal(s.verdict?.kind, "hold");
  assert.equal(s.verdict.won, false);
  assert(s.rematch);
}

await test("失敗画面のゲームまでストーリーに含め、STの消費は合計1G", () => {
  const s = rush("st", 7);
  lose(s);
  assert.equal(s.left, 7);
  assert.equal(gameOnStage(s), 7);
  assert.equal(lever(s, "miss"), undefined);
  assert.equal(s.resultNotice?.kind, "hold");
  finish(s);
  assert.equal(s.rematch, null);
  assert.equal(s.left, 6);
  assert.equal(s.verdict, null);
  assert(!overturned(s));
});

await test("前半最終Gのストーリーが外れても失敗画面では突入音なし。次のレバーで鳴る", () => {
  const s = rush("main", 1);
  lose(s);
  assert.equal(s.phase, "main");
  assert.equal(lever(s, "miss"), undefined);
  assert.equal(s.phase, "main");
  finish(s);
  assert.equal(s.phase, "st");
  assert.equal(s.left, 10);
  assert.equal(lever(s, "miss"), "stEntry");
});

await test("失敗画面のゲームは新しいストーリーを始めず、外れた役はそのまま1G消費", () => {
  const s = rush("st", 5);
  lose(s);
  lever(s, "chance");
  finish(s);
  assert.equal(s.hold, null);
  assert.equal(s.left, 4);
});

await test("失敗画面のゲームで当選すると第3停止で成功に上書きし、昇格音を1回", () => {
  for (const flag of ["strong", "middleCherry"] as const) {
    const s = rush("main", 20);
    lose(s);
    lever(s, flag);
    const spin = s.spin!;
    for (const [n, i] of (spin.nav ?? [0, 1, 2]).entries()) {
      assert(stop(s, i));
      assert.equal(overturned(s), n === 2);
    }
    assert.equal(overturnCue(s, spin), "rise");
    assert.equal(s.judge?.step, "win");
    assert.equal(s.resume, 19);
    assert.equal(s.verdict?.won, true);
    assert.equal(s.verdict?.story, s.resultNotice?.story);
    assert.equal(s.rematch, null);
    const t = reload(s);
    assert(overturned(t));
    assert.equal(lever(t, "miss"), "jackpot");
    assert.equal(t.bonusNotice?.kind, "judge");
  }
});

await test("失敗画面のゲームの途中で再読み込みしても同じ抽選と状態を保つ", () => {
  const s = rush("st", 3);
  lose(s);
  const before = reload(s);
  assert.deepEqual(before.rematch, s.rematch);
  lever(s, "strong");
  const t = reload(s);
  assert.deepEqual(t.spin?.rush, s.spin?.rush);
  assert.deepEqual(t.rematch, s.rematch);
  finish(t);
  assert(overturned(t));
});

await test("デバッグの失敗 → 確定は失敗画面のゲームの役によらず当選", () => {
  const s = rush("st", 10);
  assert(start(s, "miss", () => 0.99));
  finish(s);
  s.hold = { left: 1, total: 2, part: 0, story: "count", overturn: true };
  lever(s, "miss");
  finish(s);
  assert.equal(s.rematch?.overturn, true);
  lever(s, "miss");
  finish(s);
  assert(overturned(s));
});

await test("rematch を持たない変更前のセーブは物語の途中でも読み込める", () => {
  const s = initial();
  s.mode = "rush";
  s.phase = "st";
  s.left = 10;
  s.hold = {
    story: "count",
    part: 0,
    left: 2,
    total: 2,
    peak: 1,
  } as GameState["hold"];
  const { rematch, ...old } = s;
  assert.equal(rematch, null);
  const data = { ...snapshot(s), s: old };
  const text = JSON.stringify({ format: "melslot", version: 2, data });
  const t = readTransfer(text).s;
  assert.equal(t.rematch, null);
  assert.equal(t.mode, "rush");
  assert.equal(t.left, 10);
});
