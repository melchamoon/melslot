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
await test("旧Wの7揃いと投入済みBET・リプレイを維持する", () => {
  for (const replay of [false, true]) {
    const s = prepare(kind, replay);
    if (!replay) assert(maxBet(s));
    const copy = legacy(s, { left: 0 });
    assert.deepEqual(copy, s);
    assert(start(copy, "bell", () => 0));
    assert.equal(copy.coins, s.coins);
    assert.equal(copy.totalIn, s.totalIn);
    assert.equal(copy.spin?.betCost, replay ? 0 : 3);
  }
});

await test("旧Wの連打途中・決定直後は200枚から再開。旧1Gの実績とBETや再遊技を保つ", () => {
  for (const stage of ["first", "middle", "last", "result", "bet", "replay"]) {
    const s = prepare(kind);
    const settled = ["result", "bet", "replay"].includes(stage);
    const target = stage === "last" ? 350 : 253;
    s.judge = null;
    s.games++;
    s.coins -= 3;
    s.totalIn += 3;
    s.bonusProgress = { kind, clip: kind, games: 1, paid: 0 };
    const meter = s.meters[1];
    meter.games++;
    meter.spent += 3;
    meter.bonusGames++;
    meter.bonusSpent += 3;
    if (stage === "bet") assert(maxBet(s));
    if (stage === "replay") s.replay = true;
    let t = legacy(
      s,
      settled
        ? { amountResult: { kind, value: target }, left: target }
        : {
            left: 0,
            amount: {
              kind,
              minimum: stage === "last" ? 350 : 100,
              target,
              value: stage === "first" ? 0 : stage === "middle" ? 120 : 340,
            },
          },
    );
    assert.equal(t.left, 200);
    assert.equal(t.amount, null);
    assert.equal(t.amountResult, null);
    assert.equal(t.bet, s.bet);
    assert.deepEqual(t.bonusProgress, s.bonusProgress);
    assert.deepEqual(t.meters, s.meters);
    t = roundtrip(t);
    assert(start(t, "bell", () => 0));
    assert.equal(t.coins, s.coins);
    assert.equal(t.totalIn, s.totalIn);
    assert(t.spin?.nav);
    for (const i of t.spin.nav) assert(stop(t, i));
    assert.equal(t.games, s.games + 1);
    assert.equal(t.left, 185);
    assert.equal(t.replay, false);
    assert.equal(t.bet, false);
    assert.equal(t.meters[1].spent, t.totalIn);
  }
});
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

await test("旧直行の手前と受取前は200枚、青7とエクストラトラックはそのまま復帰", () => {
  const attack = { kind, step: 0, notes: [500] };
  const s = initial();
  assert(start(s, kind, () => 0.9));
  assert(s.spin);
  const t = legacy(s, { spin: { ...s.spin, attack } });
  assert.equal(t.spin?.attack, null);
  for (const i of [0, 1, 2]) assert(stop(t, i));
  assert.equal(t.left, 200);
  const old = legacy(t, { left: 500, attack });
  assert.equal(old.left, 200);
  assert.equal(old.attack, null);
  assert.equal(old.verdict?.kind, kind);
  assert(start(t, "miss", () => 0.9));
  const rolling = legacy(t, { left: 500, attack });
  assert.equal(rolling.attack, null);
  assert.equal(rolling.left, 200);
  assert(rolling.spin);
  assert.equal(rolling.coins, t.coins);
  for (const flag of ["blue", "countdown"] as const) {
    const other = initial();
    assert(start(other, flag, () => 0.9));
    for (const i of [0, 1, 2]) assert(stop(other, i));
    assert(other.attack);
    assert.deepEqual(roundtrip(other).attack, other.attack);
  }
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
