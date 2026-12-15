import assert from "node:assert/strict";
import test from "node:test";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import { payoutCue } from "../src/engine/sound-cues.ts";
import { alignsReels } from "../src/engine/verdict.ts";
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

await test("失敗画面のゲームで当選してもBETと復元では失敗のまま。次のレバーでセッション柄を揃える", () => {
  for (const flag of ["strong", "middleCherry"] as const) {
    const s = rush("main", 20);
    lose(s);
    lever(s, flag);
    const loss = s.resultNotice;
    assert(loss && !loss.won);
    finish(s);
    assert.equal(s.resultNotice, loss);
    assert.equal(s.bonusNotice, null);
    assert.equal(s.judge?.step, "win");
    assert.equal(s.resume, 19);
    assert.equal(s.verdict?.won, true);
    assert.equal(s.verdict?.story, s.resultNotice?.story);
    assert.equal(s.rematch, null);
    const t = reload(s);
    assert.deepEqual(t.resultNotice, loss);
    assert(maxBet(t));
    assert.deepEqual(t.resultNotice, loss);
    const ready = reload(t);
    assert.equal(lever(ready, "miss"), "jackpot");
    assert.equal(ready.resultNotice, null);
    assert.equal(ready.bonusNotice?.kind, "judge");
    assert(alignsReels(ready.spin?.verdict));
  }
});

await test("失敗画面のゲームで引いたリプレイは当落にかかわらず第3停止で鳴る", () => {
  for (const [roll, won] of [
    [0, true],
    [0.99, false],
  ] as const) {
    const s = rush("st", 5);
    lose(s);
    lever(s, "replay", roll);
    const spin = s.spin!;
    finish(s);
    assert.equal(s.verdict?.won ?? false, won);
    assert.equal(payoutCue(s, spin), "replay");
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
  assert.equal(t.verdict?.won, true);
  assert.equal(t.resultNotice?.won, false);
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
  assert.equal(s.verdict?.won, true);
  assert.equal(s.resultNotice?.won, false);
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
