import assert from "node:assert/strict";
import test from "node:test";
import { borrow, initial, maxBet, start, stop } from "../src/engine/game.ts";
import { openJudge } from "../src/engine/live-judge.ts";
import { prepareCZ } from "../src/engine/session-cz.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import {
  enterBonus,
  finishDriveJudge,
  flyDrive,
  malformed,
  snapshot,
} from "./support.ts";

function reload(s: GameState) {
  return readTransfer(writeTransfer(snapshot(s))).s;
}
function finish(s: GameState, wrong = false) {
  assert(s.spin);
  const order = s.spin.nav?.slice() ?? [2, 0, 1];
  if (wrong) {
    assert(s.spin.nav);
    order.reverse();
  }
  for (const n of order) if (!s.spin?.stopped.includes(n)) assert(stop(s, n));
}
function play(s: GameState, flag: Flag, rate = 0.99) {
  assert(start(s, flag, () => rate));
  finish(s);
}
await test("本当にボーナスへ入る当選だけ確定。停止・読込・BETでは保持し、次のレバーで解除", () => {
  const prizes = [
    ["at", "opening", "live"],
    ["top", "opening", "live"],
    ["legend", "legend", "legend"],
  ] as const;
  for (const [flag, kind, clip] of prizes) {
    let s = initial();
    play(s, flag);
    assert.equal(s.bonusNotice, null);
    assert.equal(s.bonusResult, null);
    const notice = { won: true, kind, clip };
    assert.deepEqual(s.verdict, notice);
    assert(maxBet(s));
    assert.equal(s.bonusNotice, null);
    s = reload(s);
    assert(start(s, "common", () => 0.12));
    assert.deepEqual(s.bonusNotice, notice);
    assert.equal(s.bonusNotice, s.spin?.verdict);
    const order = s.spin!.nav ?? [2, 1, 0];
    for (const i of order) {
      assert(!start(s, "miss"));
      assert(!maxBet(s));
      assert(stop(s, i));
      s = reload(s);
      assert.deepEqual(s.bonusNotice, notice, flag);
      if (s.spin) assert.equal(s.bonusNotice, s.spin.verdict);
      assert.equal(s.bonusResult, null);
    }
    assert.equal(s.games, 2);
    assert.equal(s.totalIn, 6);
    if (kind === "legend") {
      // The lever that opens LIVE JUDGE plays no game.
      assert(!maxBet(s));
      assert(openJudge(s));
      assert.equal(s.bonusNotice, null);
      assert.equal(s.totalIn, 6);
      assert.deepEqual(s.bonusProgress, { kind, clip, games: 1, paid: 15 });
      continue;
    }
    assert(maxBet(s));
    assert(!maxBet(s));
    s = reload(s);
    assert.deepEqual(s.bonusNotice, notice);
    assert(start(s, "miss", () => 0.9));
    assert.equal(s.bonusNotice, null);
    assert.equal(s.totalIn, 9);
    finish(s);
    assert.deepEqual(s.bonusProgress, { kind, clip, games: 2, paid: 15 });
  }
});

await test("CZ・高確・上位AT直行には確定も終了もなく、ストーリーは成功した後だけ告知", () => {
  for (const flag of [
    "cz",
    "high",
    "extra",
    "boost",
    "practice8",
    "prelude",
    "hold",
    "finale",
    "miss",
  ] as const) {
    const s = initial();
    play(s, flag);
    play(s, "miss");
    assert.equal(s.bonusNotice, null, flag);
    assert.equal(s.bonusResult, null);
    assert.equal(s.bonusProgress, null);
  }
  const upper = initial();
  play(upper, "extra");
  play(upper, "miss"); // 突入画面
  play(upper, "strong");
  assert(upper.run?.locked);
  for (let i = 0; i < 3; i++) play(upper, "miss");
  assert.equal(upper.verdict?.kind, "upper");
  play(upper, "miss");
  assert.equal(upper.bonusNotice, null);
  assert.equal(upper.bonusResult, null);
  const success = initial();
  play(success, "hold");
  assert(success.hold?.total);
  for (let i = success.hold.total; i > 0; i--) play(success, "miss");
  assert.equal(success.bonusNotice, null);
  assert.equal(success.verdict?.kind, "judge");
  play(success, "miss");
  assert.equal(reload(success).bonusNotice?.kind, "judge");
  const rush = initial();
  Object.assign(rush, { mode: "rush", phase: "st", left: 1 });
  play(rush, "miss");
  assert.equal(rush.mode, "normal");
  assert.equal(rush.bonusResult, null);
  const fail = initial();
  play(fail, "cz");
  play(fail, "miss"); // 突入画面
  for (let i = 0; i < 8; i++) play(fail, "miss");
  assert.equal(fail.left, 0);
  assert.equal(fail.verdict, null);
  play(fail, "miss");
  assert.deepEqual(fail.verdict, { won: false, kind: "cz" });
  assert.equal(fail.bonusResult, null);
});

await test("取りこぼしは1枚、最終ベルは超過分も含めて加算。終了はBETと再読込を越える", () => {
  let s = initial();
  play(s, "at");
  // The announcement asks for no order and uses up no medals.
  play(s, "bell");
  assert.equal(s.pay, 1);
  assert.equal(s.left, 100);
  assert(start(s, "bell", () => 0.3));
  finish(s, true);
  assert.equal(s.pay, 1);
  for (let i = 0; i < 5; i++) play(s, "bell");
  assert.equal(s.left, 10);
  s = reload(s);
  const before = s.totalOut;
  assert(start(s, "bell", () => 0.3));
  const nav = s.spin!.nav!;
  assert(stop(s, nav[0]));
  assert(stop(s, nav[1]));
  s = reload(s);
  assert.equal(s.bonusResult, null);
  assert.equal(s.totalOut, before);
  assert(stop(s, nav[2]));
  const summary = { kind: "opening", clip: "live", games: 8, paid: 92 };
  assert.deepEqual(s.bonusResult, summary);
  assert.equal(s.totalOut, 92);
  assert.equal(s.mode, "rush");
  assert.equal(s.bonusProgress, null);
  assert(maxBet(s));
  const saved = reload(s);
  assert.deepEqual(saved.bonusResult, summary);
  assert(start(saved, "miss", () => 0.8));
  assert.equal(saved.bonusResult, null);
  finish(saved);
  assert.equal(saved.bonusResult, null);
});

await test("全ボーナスで押し順ベルだけが残り枚数を減らし、小役の払出は集計する", () => {
  for (const kind of [
    "opening",
    "bonus",
    "double",
    "blue",
    "legend",
  ] as const) {
    let s = initial();
    if (kind === "opening") play(s, "at");
    else if (kind === "legend") {
      play(s, "legend");
      play(s, "miss");
      finishDriveJudge(s);
      flyDrive(s);
    } else {
      enterBonus(s, kind);
      if (kind === "blue") for (let i = 0; i < 7; i++) play(s, "miss");
    }
    s.left = 1;
    const before = s.totalOut;
    for (const [role, pay] of [
      ["common", 15],
      ["cherry", 2],
      ["melon", 5],
      ["chance", 1],
      ["strong", 1],
      ["middleCherry", 15],
    ] as const) {
      assert(start(s, role, () => 0.99));
      const added = s.spin?.value ?? 0;
      const left = s.left;
      assert(stop(s, 0));
      s = reload(s);
      finish(s);
      assert.equal(s.pay, pay);
      assert.equal(s.left, left + added);
      assert.equal(s.mode, "bonus");
      assert.equal(s.bonusResult, null);
    }
    assert.equal(s.totalOut - before, 39);
    const left = s.left;
    play(s, "bell");
    if (left > 15) assert.equal(s.left, left - 15);
    else assert(s.bonusResult);
  }
});

await test("確定画のゲームは残り1枚でもボーナスを終えない。所持不足時は貸し出し後も確定画を維持する", () => {
  for (const role of ["miss", "bell", "common"] as const) {
    const s = initial();
    s.coins = 6;
    play(s, "at");
    s.left = 1;
    assert(start(s, role, () => 0.94));
    assert.equal(s.bonusNotice?.kind, "opening");
    assert.equal(s.spin?.nav, null);
    for (const i of [0, 1, 2]) assert(stop(s, i, 0));
    const pay = { miss: 0, bell: 1, common: 15 }[role];
    assert.equal(s.pay, pay);
    assert.equal(s.coins, pay);
    assert.equal(s.left, 1);
    const t = reload(s);
    if (pay < 3) {
      assert(!start(t, "cz"));
      assert(!maxBet(t));
      borrow(t);
      assert.equal(t.coins, pay + 500);
      assert.equal(t.loan, 500);
    }
    assert.deepEqual(t.bonusNotice, {
      won: true,
      kind: "opening",
      clip: "live",
    });
    assert.equal(t.bonusResult, null);
    assert(start(t, "miss", () => 0.97));
    assert.equal(t.bonusNotice, null);
    assert.equal(t.totalIn, 9);
    assert.equal(t.totalOut, pay);
    assert.equal(t.at, 1);
  }
});

await test("同一種類への連続当選でも終了結果と次の当選は独立。別の役に割り込まれても実枚数を残す", () => {
  for (const next of ["judge", "cz", "finale"] as const) {
    let s = enterBonus(initial(), "bonus");
    play(s, "bell");
    play(s, next);
    const summary = { kind: "bonus", clip: "bonus", paid: 15, games: 2 };
    assert.deepEqual(s.bonusResult, summary);
    assert.equal(s.bonusNotice, null);
    assert.equal(s.bonusProgress, null);
    assert.equal(s.verdict?.kind, next === "finale" ? undefined : next);
    s = reload(s);
    assert.deepEqual(s.bonusResult, summary);
    assert.equal(s.verdict?.kind, next === "finale" ? undefined : next);
    play(s, "bell");
    assert.equal(s.bonusResult, null);
    assert.equal(s.bonusProgress, null);
    assert.equal(s.bonusNotice?.kind, next === "judge" ? "judge" : undefined);
  }
});

await test("DUAL DRIVEは飛行と払い出しをまとめ、上乗せ中や払い出しへの切替で終了せず再演で区切る", () => {
  let s = initial();
  play(s, "legend");
  play(s, "miss");
  assert.equal(s.bonusProgress?.games, 1);
  assert.equal(s.left, 10);
  finishDriveJudge(s);
  flyDrive(s);
  assert.equal(s.mode, "bonus");
  assert.equal(s.bonusType, "legend");
  assert.equal(s.bonusResult, null);
  assert.equal(s.bonusNotice, null);
  assert(s.legend && s.legend.total >= 500);
  // The confirmed card, ten bells in the flight and the miss that ends it.
  assert.equal(s.bonusProgress?.games, 12);
  assert.equal(s.bonusProgress.paid, 150);
  s.left = s.legend.total = 350;
  play(s, "cherry", 0.25);
  assert.equal(s.bonusProgress.paid, 152);
  assert.equal(s.left, 380);
  s = reload(s);
  for (let i = 0; i < 25; i++) play(s, "bell", 0.2);
  assert.equal(s.left, 5);
  play(s, "bell", 0);
  assert.deepEqual(s.bonusResult, {
    kind: "legend",
    clip: "legend",
    paid: 542,
    games: 39,
  });
  assert.equal(s.verdict?.kind, "legend");
  const saved = reload(s);
  assert.deepEqual(saved.bonusResult, s.bonusResult);
  play(saved, "miss");
  assert.equal(saved.bonusNotice?.kind, "legend");
  assert.equal(saved.bonusResult, null);
  assert.equal(saved.bonusProgress?.games, 1);
  assert.equal(saved.bonusProgress?.paid, 0);
});

await test("直接指定のCZはボーナスに割り込む前までを終了枚数とする", () => {
  const s = enterBonus(initial(), "bonus");
  play(s, "bell");
  prepareCZ(s, {
    kind: "cz",
    game: 4,
    result: "miss",
  });
  assert(start(s, "bell", () => 0.9));
  const t = reload(s);
  finish(t);
  assert.equal(t.totalOut, 16);
  assert.deepEqual(t.bonusResult, {
    kind: "bonus",
    clip: "bonus",
    paid: 15,
    games: 1,
  });
});

await test("不整合な確定・払出データを無視し、途中の抽選・残高・実績を保持", () => {
  const s = initial();
  play(s, "cz");
  play(s, "bell");
  const bogus = { kind: "bonus", clip: "bonus", paid: 15, games: 1 };
  for (const bad of [
    { ...bogus, paid: -1 },
    { ...bogus, paid: 16 },
    { ...bogus, games: 3 },
    { ...bogus, paid: 0, games: 0, partial: true },
    { ...bogus, kind: "upper", clip: "live" },
    { ...bogus, clip: "wrong" },
    { ...bogus, kind: "constructor" },
    { ...bogus, kind: { toString: 1 } },
    42,
  ]) {
    const corrupt = {
      ...s,
      bonusNotice: { kind: "bonus", won: true, clip: "bonus" },
      bonusResult: bad,
      bonusProgress: bad,
    };
    const t = readTransfer(malformed({ ...snapshot(s), s: corrupt })).s;
    assert.deepEqual(t, s);
  }
});
