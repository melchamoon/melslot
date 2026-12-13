import assert from "node:assert/strict";
import test from "node:test";
import {
  borrow,
  broke,
  initial,
  maxBet,
  start,
  stop,
} from "../src/engine/game.ts";
import { pushAmount } from "../src/engine/bonus-amount.ts";
import { decideJudge } from "../src/engine/live-judge.ts";
import type { GameState } from "../src/engine/types.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { snapshot } from "./support.ts";

function roundtrip(s: GameState) {
  const restored = readTransfer(writeTransfer(snapshot(s))).s;
  for (const key of [
    "amount",
    "amountResult",
    "bet",
    "coins",
    "replay",
    "totalIn",
    "left",
    "games",
  ] as const)
    assert.deepEqual(restored[key], s[key], key);
  return restored;
}
function prepare(kind: "blue" | "double", replay = false) {
  let s = initial();
  s.manualBet = true;
  for (const flag of ["judge", "miss", replay ? "replay" : "miss"] as const) {
    assert(maxBet(s));
    assert(start(s, flag, () => 0.96));
    for (const i of [0, 1, 2]) assert(stop(s, i));
    s = roundtrip(s);
  }
  assert.equal(s.judge?.step, "ready");
  assert(decideJudge(s, () => 0.99, kind));
  assert.equal(s.judge?.step, "seven");
  return roundtrip(s);
}

await test("LIVE JUDGEのWは次の賭けだけで全PUSHを完了し、確定後の再BETでも結果を保持", () => {
  let s = prepare("double");
  const coins = s.coins;
  assert(maxBet(s));
  s = roundtrip(s);
  assert(start(s, "", () => 0.95));
  assert(!s.spin);
  assert.equal(s.coins, coins - 3);
  assert.equal(s.games, 4);
  let total = 0;
  while (s.amount) {
    s = roundtrip(s);
    assert(!maxBet(s));
    assert(!start(s));
    assert(!stop(s, 0));
    total += pushAmount(s);
  }
  assert.equal(total, 343);
  assert.equal(s.coins, coins - 3);
  assert.equal(s.games, 4);
  assert(maxBet(s));
  s = roundtrip(s);
  assert.equal(s.amountResult?.value, total);
  assert(start(s, "bell", () => 0.01));
  assert(!s.amountResult);
  assert.equal(s.coins, coins - 6);
  for (const i of [0, 1, 2]) assert(stop(s, i));
  assert.equal(s.left, total - 15);
});

await test("Wは直前のリプレイを引き継ぎ、持ちメダルが空でも連打後まで貸し出さない", () => {
  let s = prepare("double", true);
  s.coins = 0;
  assert(!maxBet(s));
  assert(start(s, "", () => 0));
  while (s.amount) {
    s = roundtrip(s);
    assert(!broke(s));
    borrow(s);
    assert.equal(s.coins, 0);
    pushAmount(s);
  }
  assert.equal(s.left, 200);
  assert(broke(s));
  borrow(s);
  s = roundtrip(s);
  assert.deepEqual(s.amountResult, { kind: "double", value: 200 });
  assert.equal(s.coins, 500);
});

await test("青7は各操作とBETから復元。リプレイ、スイカの取りこぼし、最終ナビベルの誤押し", () => {
  let s = prepare("blue");
  const turns = [
    ["bell", 0.95, 200],
    ["miss", 0.4, 300],
    ["common", 0, 320],
    ["replay", 0, 340],
    ["melon", 0, 360],
    ["bell", 0.2, 420],
  ] as const;
  for (const [flag, roll, expected] of turns) {
    const before = s.coins;
    const replay = s.replay;
    assert.equal(maxBet(s), !replay);
    s = roundtrip(s);
    assert(start(s, flag, () => roll));
    assert.equal(s.coins, before - (replay ? 0 : 3));
    if (flag === "bell") assert.equal(s.spin?.nav?.length, 3);
    if (flag === "common") assert(!s.spin?.nav);
    s = roundtrip(s);
    for (const k of [0, 1, 2]) {
      assert(stop(s, k, flag === "melon" ? 0 : undefined));
      assert(!stop(s, k));
      s = roundtrip(s);
    }
    if (["bell", "melon"].includes(flag)) assert.equal(s.pay, 0);
    if (flag === "common") assert.equal(s.pay, 15);
    assert.equal(s.amount?.value ?? s.amountResult?.value, expected);
    assert.equal(s.left, expected === 420 ? 420 : 0);
  }
  assert.deepEqual(s.amountResult, { kind: "blue", value: 420, last: 15 });
  assert(!s.amount);
  assert(maxBet(s));
  s = roundtrip(s);
  assert(start(s, "miss", () => 0.89));
  assert(!s.amountResult);
  assert.equal(s.left, 420);
});
