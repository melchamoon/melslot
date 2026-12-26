import assert from "node:assert/strict";
import test from "node:test";
import { initial, start, stop } from "../src/engine/game.ts";
import { prepareCZ } from "../src/engine/session-cz.ts";
import { revealPositions } from "../src/engine/reels.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import { restoreGameState } from "../src/save-state.ts";

function session(left = 8, high = false): GameState {
  return { ...initial(), mode: "cz", left, high };
}
function turn(s: GameState, role: Flag, r = 0.99) {
  assert(start(s, role, () => r));
  for (const i of [0, 1, 2]) assert(stop(s, i));
}
await test("ハズレでも突破、共通ベルとリプレイは12ポイント優遇。次のレバーで進行", () => {
  for (const high of [true, false]) {
    const rate = high ? 0.56433 : 0.366;
    for (const role of ["miss", "bell", "common", "replay"] as const) {
      const s = session(8, high);
      const limit =
        rate + Number(role === "common" || role === "replay") * 0.12;
      turn(s, role, limit);
      assert.equal(s.run?.clear, false);
      turn(s, role, limit - 0.00001);
      assert.equal(s.run?.part, 0);
      assert.equal(s.run?.clear, true);
      assert(start(s, "miss", () => 0.99));
      assert.equal(s.run?.part, 1);
    }
  }
});
await test("残り0Gは入賞で延長。レア役の保証を復元し、ハズレでも完走する", () => {
  for (const [role, last] of [
    ["cherry", "miss"],
    ["melon", "bell"],
    ["chance", "miss"],
  ] as const) {
    let s = session(1);
    turn(s, "miss");
    for (const pay of ["common", "replay"] as const) {
      turn(s, pay);
      assert.equal(s.mode, "cz");
      assert.equal(s.left, 0);
    }
    const other = restoreGameState(structuredClone(s));
    turn(other, role, 0.25);
    assert(other.run?.clear && !other.run.locked);
    // A bell with a stop order saves the session no more than a miss does.
    turn(other, last);
    assert.equal(other.mode, "normal");
    turn(s, role, 0.24999);
    for (let part = 1; part <= 3; part++) {
      s = restoreGameState(structuredClone(s));
      assert(s.run?.locked);
      turn(s, "miss");
      assert.equal(s.run?.part, part);
      assert(s.run?.clear);
    }
    assert.equal(s.bonusType, "opening");
    assert.deepEqual(s.verdict?.won && s.verdict.session, { kind: "cz" });
    assert(start(s, "bell"));
    assert.deepEqual(s.positions, revealPositions());
    assert.equal(s.left, 100);
  }
});
await test("中段チェリーのDUAL DRIVE抽選は完走まで保持し、途中のハズレの出目を変えない", () => {
  for (const roll of [0.12499, 0.125]) {
    const s = session();
    turn(s, "middleCherry", roll);
    for (let i = 0; i < 4; i++) turn(s, "miss");
    assert.equal(s.lastRole, "miss");
    assert.equal(s.verdict?.kind, roll < 0.125 ? "legend" : "judge");
  }
});

await test("天井直前でも予約した再挑戦・延長終了を優先する", () => {
  for (const overtime of [true, false]) {
    const s = session();
    s.setting = 7;
    s.ceiling = 250;
    s.since = 249;
    prepareCZ(s, { kind: "cz", game: 8, result: "miss", overtime });
    turn(s, "miss");
    assert.equal(s.mode, overtime ? "normal" : "cz");
    assert.equal(s.left, 0);
    assert.equal(s.run?.clear, false);
  }
});

await test("通常・超・和楽器の突入Gは強レア役も精算のみ。再読み込み後も8Gを残して次レバーから判定", () => {
  for (const kind of ["cz", "high", "extra"] as const) {
    let s = initial();
    turn(s, kind);
    assert(start(s, "strong"));
    assert(stop(s, 1));
    s = restoreGameState(structuredClone(s));
    assert(stop(s, 2));
    assert(stop(s, 0));
    assert.equal(s.pay, 1);
    assert.equal(s.run, undefined);
    assert.equal(s.left, 8);
    assert.equal(s.verdict, null);
    s = restoreGameState(structuredClone(s));
    turn(s, "miss");
    assert.equal(s.left, 7);
    assert.deepEqual(s.run, {
      part: 0,
      clear: false,
      locked: false,
      drive: false,
    });
  }
});
