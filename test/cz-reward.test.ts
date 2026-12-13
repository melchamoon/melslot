import { test } from "node:test";
import assert from "node:assert/strict";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { snapshot, malformed } from "./support.ts";

function restore(s: GameState) {
  return readTransfer(writeTransfer(snapshot(s))).s;
}
function finish(s: GameState) {
  assert(s.spin);
  const spin = s.spin;
  for (const i of spin.nav ?? [0, 2, 1]) {
    if (!spin.stopped.includes(i)) assert(stop(s, i));
  }
  assert.deepEqual(s.centers, spin.centers);
  return s.verdict?.won;
}
function previous(mode: "cz" | "extra", announced: boolean): GameState {
  return {
    ...initial(),
    mode,
    left: 6,
    passed: true,
    czAnnounced: announced,
    since: 119,
    games: 151,
    coins: 132,
    totalIn: 426,
    totalOut: 58,
    extra: mode === "extra" ? 1 : 0,
  };
}
function legacy(s: GameState) {
  const old = structuredClone(s);
  for (const name of ["verdict", "legacyUpgrade"])
    Reflect.deleteProperty(old, name);
  if (old.spin) Reflect.deleteProperty(old.spin, "upperDrawn");
  return readTransfer(malformed(snapshot(old))).s;
}
await test("旧CZのVは投入済みBET・無料リプレイ・残高を保ったまま即プロローグBONUSへ。繰り返し復元しても1回", () => {
  for (const announced of [false, true])
    for (const wager of ["none", "bet", "replay"]) {
      const s = previous("cz", announced);
      if (wager === "bet") assert(maxBet(s));
      if (wager === "replay") s.replay = true;
      const t = legacy(s);
      assert.equal(t.mode, "bonus");
      assert.equal(t.bonusType, "opening");
      assert.equal(t.left, 100);
      assert.equal(t.verdict?.kind, "opening");
      assert.equal(t.at, 1);
      assert.equal(t.movies.live, 1);
      assert.equal(t.history.length, 1);
      for (const k of [
        "bet",
        "replay",
        "games",
        "coins",
        "totalOut",
        "totalIn",
        "positions",
        "centers",
      ] as const)
        assert.deepEqual(t[k], s[k]);
      const u = restore(restore(t));
      assert.deepEqual(u, t);
      assert(start(u, "bell", () => 0.9));
      assert.equal(u.totalIn, s.totalIn + (wager === "none" ? 3 : 0));
      assert.equal(u.spin?.betCost, wager === "replay" ? 0 : 3);
      assert(!finish(u));
      assert.equal(u.left, 85);
      assert.equal(u.at, 1);
      assert.equal(u.games, s.games + 1);
    }
});
await test("旧上位CZのVは移行後に未実施の1/32だけ引く。回転中リロードでもBETと抽選を増やさない", () => {
  for (const roll of [0, 1 / 32 - 1e-7, 1 / 32, 0.9])
    for (const replay of [true, false]) {
      const s = previous("extra", true);
      s.replay = replay;
      if (!replay) assert(maxBet(s));
      const first = legacy(s);
      assert(first.upper);
      assert.equal(first.left, 50);
      assert.equal(first.top, 1);
      assert(first.legacyUpgrade);
      assert.equal(first.verdict?.kind, "upper");
      const t = restore(restore(first));
      assert.deepEqual(first, t);
      const rolls = [roll, 0.99];
      assert(start(t, "", () => rolls.shift() ?? 0.9));
      assert.equal(t.legacyUpgrade, false);
      assert.deepEqual(t.centers, roll < 1 / 32 ? [7, 7, 7] : s.centers);
      assert.equal(t.mode, roll < 1 / 32 ? "legend" : "rush");
      assert.equal(t.legends, roll < 1 / 32 ? 1 : 0);
      assert.equal(t.top, 1);
      assert.equal(t.coins, s.coins);
      assert.equal(t.totalIn, s.totalIn);
      assert.equal(t.spin!.betCost, replay ? 0 : 3);
      assert(stop(t, 2));
      const u = restore(restore(t));
      assert(!start(u, "", () => assert.fail("回転済みの再抽選")));
      assert.deepEqual(u.spin, t.spin);
      assert(!u.legacyUpgrade);
      finish(u);
      assert.equal(u.games, s.games + 1);
      assert.equal(u.top, 1);
      assert.equal(u.legends, roll < 1 / 32 ? 1 : 0);
      assert.equal(u.coins, s.coins);
      assert.equal(u.totalIn, s.totalIn);
      let calls = 0;
      assert(
        start(u, "", () => {
          calls++;
          return 0.99;
        }),
      );
      const v = structuredClone(u);
      assert(!v.legacyUpgrade);
      assert.equal(calls, roll < 1 / 32 ? 5 : 4);
    }
});
await test("旧セーブが第2停止ならその役の精算後に次の有効レバーへ当選結果を引き継ぐ", () => {
  for (const announced of [false, true])
    for (const mode of ["cz", "extra"] as const) {
      const s = previous(mode, announced);
      assert(start(s, "", () => 0.2));
      assert.equal(s.spin?.role, "bell");
      assert(stop(s, 1));
      assert(stop(s, 0));
      const t = legacy(s);
      assert.deepEqual(t.spin?.stopped, [1, 0]);
      assert.equal(t.mode, mode);
      assert(finish(t));
      assert.equal(t.games, s.games + 1);
      assert.equal(t.pay, 15);
      assert.equal(t.coins, s.coins + 15);
      assert.equal(t.verdict?.kind, mode === "cz" ? "opening" : "upper");
      assert.equal(t.mode, mode === "cz" ? "bonus" : "rush");
      assert.equal(t.legacyUpgrade, mode === "extra");
      assert.deepEqual(restore(t), t);
    }
});
await test("上位CZの1/32は当選したGで抽選。最初・途中・最終Gの保存からでも再抽選しない", () => {
  for (const left of [10, 6, 1])
    for (const roll of [0, 1 / 32 - 1e-7, 1 / 32, 0.99]) {
      const s: GameState = { ...initial(), mode: "extra", left };
      const rolls = [0.2, 0.01, roll];
      assert(start(s, "", () => rolls.shift() ?? 0.99));
      assert.equal(s.spin?.event, roll < 1 / 32 ? "legend" : "pass");
      assert(s.spin?.upperDrawn);
      assert(stop(s, 1));
      const t = restore(s);
      assert(finish(t));
      assert.equal(t.mode, roll < 1 / 32 ? "legend" : "rush");
      assert.equal(t.left, roll < 1 / 32 ? 7 : 50);
      assert.equal(t.games, 1);
      assert.equal(t.pay, 15);
      assert.equal(t.top, 1);
      assert.equal(t.meters[1].extraAttempts, 1);
      assert.equal(t.meters[1].extraClear, 1);
      assert.equal(t.verdict?.kind, roll < 1 / 32 ? "legend" : "upper");
      assert(!restore(t).legacyUpgrade);
    }
});
await test("上位V保証は突入時のレバーで1/32を保存。追加のCZ回転と重複当選を挟まない", () => {
  for (const roll of [0, 1 / 32, 0.99]) {
    const s: GameState = {
      ...initial(),
      upperTicket: true,
      points: 1000,
      mode: "rush",
      phase: "main",
      left: 1,
    };
    const rolls = [0.92, 0.8, 0.81, 0.82, roll];
    assert(start(s, "", () => rolls.shift() ?? 0.99));
    assert.equal(s.spin!.role, "miss");
    assert.equal(s.spin!.ticketDrive, roll < 1 / 32);
    assert(stop(s, 2));
    const t = restore(s);
    assert(finish(t));
    assert.equal(t.mode, roll < 1 / 32 ? "legend" : "rush");
    assert.equal(t.games, 1);
    assert.equal(t.top, 1);
    assert.equal(t.extra, 1);
    assert.equal(t.left, roll < 1 / 32 ? 7 : 50);
    assert.equal(t.totalIn, 3);
    assert.equal(t.verdict?.kind, roll < 1 / 32 ? "legend" : "upper");
    assert.equal(t.upperTicket, false);
    assert.equal(t.meters[1].extraAttempts, 1);
    assert.equal(t.meters[1].extraClear, 1);
    assert(!restore(t).legacyUpgrade);
  }
});
