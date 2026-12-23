import assert from "node:assert/strict";
import test from "node:test";
import { initial, start, stop } from "../src/engine/game.ts";
import { payoutCue, practiceCue } from "../src/engine/sound-cues.ts";
import { decideJudge } from "../src/engine/live-judge.ts";
import { beforeSettlement, holdScene } from "../src/scene-view.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { enterBonus, snapshot } from "./support.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import { period, stopCount } from "../src/engine/reels.ts";

function play(s: GameState, flag: Flag, elapsed?: number) {
  assert(start(s, flag, () => 0.98));
  const spin = s.spin!;
  assert.equal(payoutCue(s, spin), "");
  for (const i of spin.nav ?? [2, 0, 1]) {
    assert(stop(s, i, elapsed));
    if (spin.stopped.length < 3) assert.equal(payoutCue(s, spin), "");
  }
  return payoutCue(s, spin);
}

await test("弱・強セッション目は全20コマで入賞し、第3停止だけ専用音", () => {
  for (const [role, sound] of [
    ["chance", "session"],
    ["strong", "strongSession"],
  ] as const)
    for (let i = 0; i < stopCount; i++) {
      const s = initial();
      assert.equal(play(s, role, (i * period) / stopCount), sound);
      assert.equal(s.lastRole, role);
      assert.equal(s.pay, 1);
    }
});

await test("チェリー・スイカは入賞時だけ専用音。中段チェリーも専用音で、取りこぼしには付けない", () => {
  for (const flag of ["cherry", "melon"] as const) {
    const pays = new Set<number>();
    for (let i = 0; i < stopCount; i++) {
      const s = initial();
      const sound = play(s, flag, (i * period) / stopCount);
      assert.equal(sound, s.pay > 0 ? flag : "");
      pays.add(s.pay);
    }
    assert(pays.has(0));
    assert.equal(pays.size, 2);
  }
  assert.equal(play(initial(), "middleCherry"), "middleCherry");
  assert.equal(play(initial(), "miss"), "");
  for (const flag of ["bell", "replay"] as const)
    assert.equal(play(initial(), flag), flag);
  assert.equal(play(initial(), "common"), "bell");
});

await test("当落保留の実入賞も鳴り、次のレバーのセッション柄揃いと本回転のハズレは鳴らない", () => {
  const s = initial();
  assert.equal(play(s, "reverse"), "session");
  assert.equal(s.lastRole, "chance");
  assert.equal(s.verdict?.kind, "cz");
  assert.equal(play(s, "miss"), "");
});

await test("確定画でもボーナス中でも実際のセッション目の入賞音が鳴る", () => {
  const s = initial();
  assert.equal(play(s, "judge"), "");
  assert.equal(play(s, "strong"), "strongSession");
  assert(s.bonusNotice);
  assert.equal(s.pay, 1);
  assert.equal(play(s, "chance"), "session");
  assert(decideJudge(s, () => 0.99, "bonus"));
  s.left = 1;
  assert.equal(play(s, "strong"), "strongSession");
  assert.equal(s.pay, 1);
  assert.equal(s.left, 1);
  assert.equal(s.bonusResult, null);
});

await test("確定画面でもベル・リプレイ・弱セッション目・通常チェリー・スイカは入賞時の音を使う", () => {
  for (const [role, sound] of [
    ["bell", "bell"],
    ["replay", "replay"],
    ["chance", "session"],
    ["cherry", "cherry"],
    ["melon", "melon"],
  ] as const) {
    const s = initial();
    play(s, "judge");
    assert.equal(play(s, role), sound);
    assert(s.bonusNotice);
  }
});

await test("6通りの押し順は正解時のみベル音。共通ベルと違い、誤順なら払出もない", () => {
  const orders = new Set<string>();
  for (let n = 0; n < 6; n++) {
    for (const wrong of [false, true]) {
      const s = enterBonus(initial(), "bonus");
      assert(start(s, "bell", () => (n + 0.5) / 6));
      const spin = s.spin!;
      assert(spin.nav);
      const [a, b, c] = spin.nav;
      orders.add(spin.nav.join(""));
      for (const i of wrong ? [b, a, c] : [a, b, c]) assert(stop(s, i));
      assert.equal(payoutCue(s, spin), wrong ? "" : "bell");
      assert.equal(s.pay, wrong ? 0 : 15);
      assert.equal(stop(s, c), false);
    }
  }
  assert.equal(orders.size, 6);
});

await test("確定、LIVE JUDGE、青の枚数決定でも実際のベルを鳴らす", () => {
  for (const role of ["bell", "common"] as const) {
    const s = initial();
    play(s, "judge");
    assert.equal(play(s, role), "bell");
    assert.equal(s.bonusNotice?.kind, "judge");
    assert.equal(play(s, role), "bell");
    assert.equal(s.judge?.step, "ready");
    assert(decideJudge(s, () => 0));
    assert.equal(play(s, role), "bell");
    assert.equal(s.amount?.kind, "blue");
  }
});

await test("ボーナスの残り1枚でも実入賞に応じて第3停止で鳴る", () => {
  for (const [role, cue, pay] of [
    ["bell", "bell", 15],
    ["common", "bell", 15],
    ["cherry", "cherry", 2],
    ["melon", "melon", 5],
    ["chance", "session", 1],
  ] as const) {
    const s = enterBonus(initial(), "bonus");
    play(s, "miss");
    s.left = 1;
    assert.equal(play(s, role), cue);
    assert.equal(s.pay, pay);
    assert.equal(!!s.bonusResult, role === "bell");
    if (role !== "bell") assert.equal(s.left, 1);
    assert.equal(s.resultBet, false);
  }
  const s = enterBonus(initial(), "bonus");
  play(s, "miss");
  s.left = 1;
  assert(start(s, "bell", () => 0.98));
  const spin = s.spin;
  assert(spin?.nav);
  const [first, second, third] = spin.nav;
  for (const i of [second, first, third]) assert(stop(s, i));
  assert(s.bonusResult);
  assert.equal(s.pay, 0);
  assert.equal(payoutCue(s, spin), "");
});

await test("練習の青緑赤だけ新たな1マスの点灯時に鳴り、同時入賞と独立する", () => {
  const s = initial();
  function practice(flag: Flag, sound: string, payout = "") {
    delete s.scene;
    assert(start(s, flag, () => (flag === "miss" ? 0.1 : 0.98)));
    const spin = s.spin!;
    for (const i of [0, 1]) {
      assert(stop(s, i));
      assert.equal(practiceCue(s, s.cue ?? undefined), "");
    }
    const before = beforeSettlement(s);
    assert(stop(s, 2));
    holdScene(s, before);
    assert.equal(practiceCue(s, before.cue), sound);
    assert.equal(payoutCue(s, spin), payout);
    const restored = readTransfer(writeTransfer(snapshot(s))).s;
    assert.equal(practiceCue(restored, restored.cue ?? undefined), "");
  }
  practice("practice16", "");
  for (const target of [8, 16]) {
    assert.equal(s.cue?.course?.target, target);
    for (const flag of ["skillUp", "fullCombo"] as const) practice(flag, flag);
    practice("excellent", "practiceRed");
    practice("miss", "");
    practice("chance", "practiceRed", "session");
    practice("common", "skillUp", "bell");
    practice("melon", "practiceRed", "melon");
    practice("bell", "", "bell");
  }
  assert.equal(s.cue?.left, 3);
  practice("miss", "");
});
