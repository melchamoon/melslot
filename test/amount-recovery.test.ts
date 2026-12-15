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
import { decideJudge } from "../src/engine/live-judge.ts";
import type { GameState } from "../src/engine/types.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { malformed, snapshot } from "./support.ts";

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

function legacy(s: GameState, fields: Record<string, unknown>) {
  return readTransfer(malformed({ ...snapshot(s), s: { ...s, ...fields } })).s;
}
const kind = "double";
await test("旧Wで消化済みの払い出しを再付与せず、不整合のある旧抽選を拒否する", () => {
  const s = prepare(kind);
  s.judge = null;
  for (const left of [15, 185, 335]) {
    const progress = { kind, clip: kind, paid: 15, games: 2 };
    const t = legacy(s, { bonusProgress: progress, totalOut: 15, left });
    assert.equal(t.left, left);
    assert.deepEqual(t.bonusProgress, progress);
    assert.equal(t.replay, false);
  }
  for (const amount of [
    { kind, minimum: 100, target: 351, value: 0 },
    { kind, minimum: 100, target: 225, value: 225 },
    { kind, minimum: 350, target: 250, value: 0 },
  ])
    assert.throws(() => legacy(s, { amount, left: 0 }));
  assert.throws(() =>
    legacy(s, { amountResult: { kind, value: 250 }, left: 260 }),
  );
  assert.throws(() =>
    legacy(s, { amountResult: { kind, value: 250, last: 5 }, left: 250 }),
  );
});

await test("青7は各操作とBETから復元。リプレイ、スイカの取りこぼし、終了時の左中右ベルの誤押し", () => {
  let s = prepare("blue");
  const turns = [
    ["bell", 0.95, 50],
    ["miss", 0.4, 100],
    ["common", 0, 150],
    ["miss", 0, 200],
    ["miss", 0, 250],
    ["miss", 0, 300],
    ["replay", 0, 350],
    ["melon", 0, 450],
    ["bell", 0.2, 450],
  ] as const;
  for (const [flag, roll, expected] of turns) {
    const before = s.coins;
    const replay = s.replay;
    assert.equal(maxBet(s), !replay);
    s = roundtrip(s);
    assert(start(s, flag, () => roll));
    assert.equal(s.coins, before - (replay ? 0 : 3));
    if (flag === "bell") assert.deepEqual(s.spin?.nav, [0, 1, 2]);
    if (flag === "common") assert(!s.spin?.nav);
    s = roundtrip(s);
    const total = s.amount?.value;
    const wrongOrder = flag === "bell" && total === 450;
    const order = wrongOrder ? [2, 1, 0] : [0, 1, 2];
    for (const [index, k] of order.entries()) {
      assert(stop(s, k, flag === "melon" ? 0 : undefined));
      assert(!stop(s, k));
      if (index < 2) assert.equal(s.amount?.value, total);
      s = roundtrip(s);
    }
    if (wrongOrder || flag === "melon") assert.equal(s.pay, 0);
    else if (flag === "bell" || flag === "common") assert.equal(s.pay, 15);
    assert.equal(s.amount?.value ?? s.amountResult?.value, expected);
    assert.equal(s.left, s.amountResult ? 450 : 0);
  }
  assert.deepEqual(s.amountResult, { kind: "blue", value: 450, last: 0 });
  assert(!s.amount);
  assert(maxBet(s));
  s = roundtrip(s);
  assert(start(s, "miss", () => 0.89));
  assert(!s.amountResult);
  assert.equal(s.left, 450);
});
