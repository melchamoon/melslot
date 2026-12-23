import { test } from "node:test";
import assert from "node:assert/strict";
import { initial, start, stop } from "../src/engine/game.ts";
import { climbGames } from "../src/engine/climb.ts";
import type { GameState } from "../src/engine/types.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { snapshot } from "./support.ts";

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
await test("上位CZの1/32は当選したGで抽選。途中・最終G・延長の保存からでも再抽選しない", () => {
  for (const left of [5, 1, 0])
    for (const roll of [0, 1 / 32 - 1e-7, 1 / 32, 0.99]) {
      const s: GameState = { ...initial(), mode: "extra", left };
      s.run = { part: 3, clear: false, locked: false, drive: false };
      // The role, the common bell that alone survives at 0 G, the pass and the
      // upgrade.
      const rolls = [0.2, left ? 0.99 : 0, 0, roll];
      assert(start(s, "", () => rolls.shift() ?? 0.99));
      assert.equal(s.spin?.event, roll < 1 / 32 ? "legend" : "pass");
      assert(stop(s, 1));
      const t = restore(s);
      assert(finish(t));
      assert.equal(t.mode, roll < 1 / 32 ? "legend" : "rush");
      assert.equal(t.left, roll < 1 / 32 ? climbGames : 50);
      assert.equal(t.games, 1);
      assert.equal(t.pay, left ? 1 : 15);
      assert.equal(t.top, 1);
      assert.equal(t.meters[1].extraAttempts, 1);
      assert.equal(t.meters[1].extraClear, 1);
      assert.equal(t.verdict?.kind, roll < 1 / 32 ? "legend" : "upper");
      assert.equal(t.judge?.drive, roll < 1 / 32 ? true : undefined);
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
    assert.equal(t.left, roll < 1 / 32 ? climbGames : 50);
    assert.equal(t.totalIn, 3);
    assert.equal(t.verdict?.kind, roll < 1 / 32 ? "legend" : "upper");
    assert.equal(t.judge?.drive, roll < 1 / 32 ? true : undefined);
    assert.equal(t.upperTicket, false);
    assert.equal(t.meters[1].extraAttempts, 1);
    assert.equal(t.meters[1].extraClear, 1);
  }
});
