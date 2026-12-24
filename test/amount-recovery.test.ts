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
import { decideJudge, openJudge } from "../src/engine/live-judge.ts";
import { skyFloor } from "../src/engine/sky.ts";
import type { GameState } from "../src/engine/types.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { dice, malformed, snapshot } from "./support.ts";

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
  for (const flag of ["judge", replay ? "replay" : "miss"] as const) {
    assert(maxBet(s));
    assert(start(s, flag, () => 0.96));
    for (const i of [0, 1, 2]) assert(stop(s, i));
    s = roundtrip(s);
  }
  assert(openJudge(s));
  s = roundtrip(s);
  assert.equal(s.judge?.step, "ready");
  assert(decideJudge(s, () => 0.99, kind));
  assert.equal(s.judge?.step, "seven");
  return roundtrip(s);
}

await test("Wは着地時点で200枚。BET後に復元しても、次の1Gからベルを払い出す", () => {
  let s = prepare("double");
  assert.equal(s.left, 200);
  const { coins, totalIn, games } = s;
  assert(maxBet(s));
  s = roundtrip(s);
  assert(start(s, "bell", () => 0.01));
  assert.equal(s.coins, coins - 3);
  assert.equal(s.games, games);
  assert(s.spin?.nav);
  for (const n of s.spin.nav) {
    assert(stop(s, n));
    s = roundtrip(s);
  }
  assert.equal(s.games, games + 1);
  assert.equal(s.coins, coins + 12);
  assert.equal(s.totalIn, totalIn + 3);
  assert.equal(s.left, 185);
  assert.deepEqual(s.bonusProgress, {
    kind: "double",
    clip: "double",
    games: 1,
    paid: 15,
  });
});

await test("Wは直前のリプレイを引き継ぎ、持ちメダルが空でも最初の停止まで借入不要", () => {
  let s = prepare("double", true);
  s.coins = 0;
  assert(!maxBet(s));
  assert(start(s, "miss", () => 0));
  s = roundtrip(s);
  assert(!broke(s));
  borrow(s);
  assert.equal(s.coins, 0);
  for (const i of [2, 1, 0]) assert(stop(s, i));
  assert.equal(s.left, 200);
  assert(broke(s));
  borrow(s);
  assert.equal(roundtrip(s).coins, 500);
});

function edited(s: GameState, fields: Record<string, unknown>) {
  return readTransfer(malformed({ ...snapshot(s), s: { ...s, ...fields } })).s;
}
const kind = "double";
await test("不整合のある枚数抽選を拒否する", () => {
  const s = prepare(kind);
  s.judge = null;
  for (const amount of [
    { kind, minimum: 100, target: 351, value: 0 },
    { kind, minimum: 100, target: 225, value: 225 },
    { kind, minimum: 350, target: 250, value: 0 },
  ])
    assert.throws(() => edited(s, { amount, left: 0 }));
  assert.throws(() =>
    edited(s, { amountResult: { kind, value: 250 }, left: 260 }),
  );
  assert.throws(() =>
    edited(s, { amountResult: { kind, value: 250, last: 5 }, left: 250 }),
  );
});

await test("青7はBETと各停止から上乗せを復元し、メダルの精算と払い出しも維持する", () => {
  for (const seed of [41, 42, 43]) {
    const rng = dice(seed);
    let s = prepare("blue");
    for (let games = 0; !s.amountResult; games++) {
      assert(games < 40);
      const before = s.coins;
      const replay = s.replay;
      assert.equal(maxBet(s), !replay);
      s = roundtrip(s);
      assert(start(s, "", rng));
      assert.equal(s.coins, before - (replay ? 0 : 3));
      s = roundtrip(s);
      for (const reel of s.spin?.nav ?? [2, 0, 1]) {
        assert(stop(s, reel, 0));
        assert(!stop(s, reel, 0));
        s = roundtrip(s);
      }
      assert.equal(s.coins, before - (replay ? 0 : 3) + s.pay);
      assert.equal(s.left, s.amountResult?.value ?? 0);
    }
    const { value } = s.amountResult;
    assert(value >= skyFloor);
    assert(!s.amount);
    if (!s.replay) assert(maxBet(s));
    s = roundtrip(s);
    assert(start(s, "miss", rng));
    assert(!s.amountResult);
    assert.equal(s.left, value);
  }
});
