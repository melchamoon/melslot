import assert from "node:assert/strict";
import test from "node:test";
import { borrow, initial, maxBet, start, stop } from "../src/engine/game.ts";
import { prepareCZ } from "../src/engine/session-cz.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import {
  persist,
  readTransfer,
  restore,
  writeTransfer,
} from "../src/storage.ts";
import { malformed, snapshot } from "./support.ts";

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
function disk() {
  const data = new Map<string, string>();
  return {
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    getItem: (key: string) => data.get(key) ?? null,
  };
}

await test("旧版のボーナス途中から音量変更、再保存、再読込を挟んでも復元後の集計と分かる", () => {
  const s = initial();
  play(s, "bonus");
  play(s, "bell");
  play(s, "bell");
  assert.equal(s.totalOut, 30);
  for (const k of ["bonusProgress", "bonusNotice", "bonusResult"])
    Reflect.deleteProperty(s, k);
  const store = disk();
  persist(store, snapshot(s));
  const old = restore(store)!;
  assert.equal(old.s.bonusProgress?.partial, true);
  old.levels.music = 23;
  persist(store, old);
  const current = restore(store)!;
  assert.equal(current.levels.music, 23);
  assert.equal(current.s.bonusProgress?.partial, true);
  assert.equal(current.s.bonusProgress?.games, 0);
  assert.equal(current.s.bonusResult, null);
  const skipped = reload(current.s);
  prepareCZ(skipped, {
    kind: "cz",
    game: 2,
    actor: "auto",
    lock: 0,
    color: "auto",
    result: "miss",
  });
  play(skipped, "bell");
  assert.equal(skipped.bonusResult, null);
  assert.equal(reload(skipped).bonusResult, null);
  for (let i = 0; i < 5; i++) play(current.s, "bell");
  assert.deepEqual(reload(current.s).bonusResult, {
    kind: "bonus",
    clip: "bonus",
    games: 5,
    paid: 75,
    partial: true,
  });
  assert.equal(current.s.totalOut, 105);
});

await test("本当にボーナスへ入る当選だけ確定。停止・読込・BETでは保持し、次のレバーで解除", () => {
  const prizes = [
    ["at", "opening", "live"],
    ["top", "opening", "live"],
    ["bonus", "bonus", "bonus"],
    ["double", "double", "double"],
    ["countdown", "double", "countdown"],
    ["blue", "blue", "blue"],
    ["premium", "premium", "premium"],
    ["episode", "episode", "episode"],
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
    assert(start(s, "bell", () => 0.12));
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
  play(upper, "strong");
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
  for (let i = 0; i < 8; i++) play(fail, "miss");
  assert.deepEqual(fail.verdict, { won: false, kind: "cz" });
  assert.equal(fail.bonusResult, null);
});

await test("取りこぼしは0枚、最終ベルは超過分も含めて加算。終了はBETと再読込を越える", () => {
  let s = initial();
  play(s, "at");
  assert(start(s, "bell", () => 0.3));
  finish(s, true);
  assert.equal(s.pay, 0);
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
  const summary = { kind: "opening", clip: "live", games: 7, paid: 90 };
  assert.deepEqual(s.bonusResult, summary);
  assert.equal(s.totalOut, 90);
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

await test("確定直後の1G終了は結果を優先。所持不足や貸し出しで消えず、重複計上しない", () => {
  for (const end of [false, true]) {
    const s = initial();
    s.coins = 6;
    play(s, "blue");
    if (end) s.left = 1;
    assert(start(s, "bell", () => 0.94));
    assert.equal(s.bonusNotice?.kind, "blue");
    finish(s, true);
    assert.equal(s.coins, 0);
    const t = reload(s);
    assert(!start(t, "episode"));
    assert(!maxBet(t));
    borrow(t);
    assert.equal(t.coins, 500);
    assert.equal(t.loan, 500);
    assert.deepEqual(
      t.bonusNotice,
      end ? null : { won: true, kind: "blue", clip: "blue" },
    );
    assert.deepEqual(
      t.bonusResult,
      end ? { kind: "blue", clip: "blue", games: 1, paid: 0 } : null,
    );
    assert(start(t, "miss", () => 0.97));
    assert.equal(t.bonusResult, null);
    assert.equal(t.bonusNotice, null);
    assert.equal(t.totalIn, 9);
    assert.equal(t.totalOut, 0);
    assert.equal(t.hits, 1);
  }
});

await test("同一種類への連続当選でも終了結果と次の当選は独立。別の役に割り込まれても実枚数を残す", () => {
  for (const next of ["bonus", "blue", "cz", "finale"] as const) {
    let s = initial();
    play(s, "bonus");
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
    if (next === "bonus" || next === "blue") {
      assert.equal(s.bonusNotice?.kind, next);
      assert.deepEqual(s.bonusProgress, {
        kind: next,
        clip: next,
        paid: 15,
        games: 1,
      });
    } else {
      assert.equal(s.bonusNotice, null);
    }
  }
});

await test("DUAL DRIVEは7Gと払い出しをまとめ、上乗せ中や払い出しへの切替で終了せず再演で区切る", () => {
  let s = initial();
  play(s, "legend");
  play(s, "miss");
  assert.equal(s.bonusProgress?.games, 1);
  assert.equal(s.left, 7);
  for (let i = 0; i < 7; i++) play(s, "bell", 0.2);
  assert.equal(s.mode, "bonus");
  assert.equal(s.bonusType, "legend");
  assert.equal(s.bonusResult, null);
  assert.equal(s.bonusNotice, null);
  assert.equal(s.left, 350);
  play(s, "cherry", 0.25);
  assert.equal(s.bonusProgress?.paid, 107);
  assert.equal(s.left, 378);
  s = reload(s);
  for (let i = 0; i < 25; i++) play(s, "bell", 0.2);
  assert.equal(s.left, 3);
  play(s, "bell", 0);
  assert.deepEqual(s.bonusResult, {
    kind: "legend",
    clip: "legend",
    paid: 497,
    games: 35,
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

await test("上位プレミアは青7を保持。直接指定のCZは割り込む前までを終了枚数とする", () => {
  const s = initial();
  Object.assign(s, { mode: "rush", upper: true, phase: "main", left: 10 });
  play(s, "blue");
  play(s, "bell");
  assert.equal(s.bonusNotice?.clip, "premium");
  prepareCZ(s, {
    kind: "cz",
    game: 4,
    actor: "M",
    lock: 1,
    color: "red",
    result: "miss",
  });
  assert(start(s, "bell", () => 0.9));
  const t = reload(s);
  finish(t);
  assert.equal(t.totalOut, 30);
  assert.deepEqual(t.bonusResult, {
    kind: "blue",
    clip: "premium",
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
