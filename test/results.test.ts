import { enterBonus, snapshot } from "./support.ts";
import type { GameState, Flag } from "../src/engine/types.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { initial, borrow, start, stop, maxBet } from "../src/engine/game.ts";
import { latest } from "../src/engine/results.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";

function spin(s: GameState, flag: Flag | "") {
  borrow(s);
  assert(start(s, flag, () => 0.99));
  for (const i of s.spin!.nav || [0, 1, 2]) stop(s, i);
}
await test("AT終了の集計は突入後から。貸出は除外し、リプレイを反映", () => {
  let s = initial();
  s.coins = 3;
  spin(s, "at");
  for (let i = 0; i < 7; i++) spin(s, "bell");
  spin(s, "replay");
  const old = snapshot(s);
  Object.assign(old.s.live!, {
    perfect: 5,
    great: 2,
    good: 1,
    combo: 3,
    longest: 4,
  });
  s = readTransfer(writeTransfer(old)).s;
  assert(s.live && !("perfect" in s.live));
  assert.equal(s.live.spent, 3);
  for (let i = 0; i < 19; i++) spin(s, "miss");
  assert.equal(s.loan, 500);
  assert.deepEqual(latest(s), {
    end: 28,
    games: 27,
    paid: 105,
    net: 27,
    chain: 0,
    upper: false,
    best: true,
  });
  assert.equal(s.coins, 527);
  assert(maxBet(s));
  Object.assign(s.lives[0], { longest: 4, taps: 8, perfect: 5 });
  s = readTransfer(writeTransfer(snapshot(s))).s;
  assert(s.bet);
  assert(!("taps" in s.lives[0]));
  assert.equal(latest(s)?.paid, 105);
  spin(s, "miss");
  assert.equal(latest(s), null);
});
await test("上位CZを経ても同じATとして集計し、結果を直近10件保存", () => {
  const s = initial();
  for (let n = 0; n < 11; n++) {
    enterBonus(s, "bonus");
    for (let i = 0; i < 7; i++) spin(s, "bell");
    s.points = 1000;
    s.left = 1;
    spin(s, "miss");
    spin(s, "strong");
    assert(s.upper);
    spin(s, "miss"); // The upper CZ result is a paid game before the ST.
    assert.equal(s.left, 50);
    for (let i = 0; i < 60; i++) spin(s, "miss");
    const run = latest(s);
    assert(run);
    assert(run.upper);
    assert.equal(run.chain, 1);
    // LIVE JUDGE adds two paid games, and the upper CZ result adds one.
    assert.equal(run.games, 72);
    assert.equal(run.paid, 106);
  }
  assert.equal(s.lives.length, 10);
  assert.equal(s.lives[0].end, s.games);
});
