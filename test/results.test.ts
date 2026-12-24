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
  for (let i = 0; i < 8; i++) spin(s, "bell");
  spin(s, "replay");
  s = readTransfer(writeTransfer(snapshot(s))).s;
  assert(s.live);
  assert.equal(s.live.spent, 3);
  for (let i = 0; i < 19; i++) spin(s, "miss");
  assert.equal(s.loan, 500);
  assert.deepEqual(latest(s), {
    end: 29,
    games: 28,
    paid: 106,
    net: 25,
    chain: 0,
    upper: false,
    best: true,
  });
  assert.equal(s.coins, 525);
  assert(maxBet(s));
  s = readTransfer(writeTransfer(snapshot(s))).s;
  assert(s.bet);
  assert.equal(latest(s)?.paid, 106);
  spin(s, "miss");
  assert.equal(latest(s), null);
});
await test("上位CZを経ても同じATとして集計し、結果を直近10件保存", () => {
  const s = initial();
  for (let n = 0; n < 11; n++) {
    // A win soon after an upper live would start another upper live.
    s.returning = false;
    enterBonus(s, "bonus");
    for (let i = 0; i < 7; i++) spin(s, "bell");
    s.points = 1000;
    s.left = 1;
    spin(s, "miss");
    spin(s, "miss");
    spin(s, "strong");
    for (let i = 0; i < 3; i++) spin(s, "miss");
    assert(s.upper);
    spin(s, "miss"); // The upper CZ result is a paid game before the ST.
    assert.equal(s.left, 50);
    for (let i = 0; i < 60; i++) spin(s, "miss");
    const run = latest(s);
    assert(run);
    assert(run.upper);
    assert.equal(run.chain, 1);
    // The confirmed card and the upper CZ result add one paid game each.
    assert.equal(run.games, 75);
    assert.equal(run.paid, 106);
  }
  assert.equal(s.lives.length, 10);
  assert.equal(s.lives[0].end, s.games);
});
