import assert from "node:assert/strict";
import test from "node:test";
import { initial, start, stop } from "../src/engine/game.ts";
import { payoutCue } from "../src/engine/signal.ts";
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
  for (const role of ["chance", "strong"] as const)
    for (let i = 0; i < stopCount; i++) {
      const s = initial();
      assert.equal(play(s, role, (i * period) / stopCount), "session");
      assert.equal(s.lastRole, role);
      assert.equal(s.pay, 1);
    }
});

await test("チェリー・スイカは入賞と取りこぼし双方で無音。ベルとリプレイは各専用音", () => {
  for (const flag of ["cherry", "melon"] as const) {
    const pays = new Set<number>();
    for (let i = 0; i < stopCount; i++) {
      const s = initial();
      assert.equal(play(s, flag, (i * period) / stopCount), "");
      pays.add(s.pay);
    }
    assert(pays.has(0));
    assert.equal(pays.size, 2);
  }
  for (const flag of ["middleCherry", "premium", "miss", "bonus"] as const)
    assert.equal(play(initial(), flag), "");
  for (const flag of ["bell", "replay"] as const)
    assert.equal(play(initial(), flag), flag);
  assert.equal(play(initial(), "common"), "bell");
});

await test("当落保留の実入賞も鳴り、次のレバーの花揃いと本回転のハズレは鳴らない", () => {
  const s = initial();
  assert.equal(play(s, "reverse"), "session");
  assert.equal(s.lastRole, "chance");
  assert.equal(s.verdict?.kind, "cz");
  assert.equal(play(s, "miss"), "");
});

await test("確定画では実際の入賞音を重ね、最終リザルトはジングルだけ", () => {
  const s = initial();
  assert.equal(play(s, "bonus"), "");
  assert.equal(play(s, "strong"), "session");
  assert(s.bonusNotice);
  assert.equal(s.pay, 1);
  assert.equal(play(s, "chance"), "session");
  s.left = 1;
  assert.equal(play(s, "strong"), "");
  assert.equal(s.pay, 1);
  assert(s.bonusResult);
});

await test("確定画面のベル・リプレイ・弱セッション目は成立時の音を使い、チェリーとスイカは無音", () => {
  for (const [role, sound] of [
    ["bell", "bell"],
    ["replay", "replay"],
    ["chance", "session"],
    ["cherry", ""],
    ["melon", ""],
  ] as const) {
    const s = initial();
    play(s, "bonus");
    assert.equal(play(s, role), sound);
    assert(s.bonusNotice);
  }
});
