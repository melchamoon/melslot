import test from "node:test";
import assert from "node:assert/strict";
import {
  borrow,
  broke,
  initial,
  maxBet,
  start,
  stop,
} from "../src/engine/game.ts";
import { decideJudge } from "../src/engine/live-judge.ts";
import { sevenPositions, symbolAt } from "../src/engine/reels.ts";
import { totalMeter } from "../src/engine/counters.ts";
import { pushAmount } from "../src/engine/bonus-amount.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { lockCabinet } from "../src/release.ts";
import { describe } from "../src/debug/draw-plans.ts";
import { previewAmount } from "../src/debug/judge.ts";
import { snapshot } from "./support.ts";

const reload = (s: GameState) => readTransfer(writeTransfer(snapshot(s))).s;
function finish(s: GameState) {
  assert(s.spin);
  for (const index of s.spin.nav ?? [1, 0, 2]) {
    if (s.spin && !s.spin.stopped.includes(index)) assert(stop(s, index));
  }
}
function play(s: GameState, flag: Flag | "", roll = 0.98) {
  assert(start(s, flag, () => roll));
  finish(s);
}
function rush(): GameState {
  return { ...initial(), mode: "rush", phase: "main", left: 32 };
}
function win() {
  let s = rush();
  play(s, "cherry");
  while (s.hold) {
    s = reload(s);
    play(s, "miss");
  }
  assert(s.verdict?.kind === "judge");
  return s;
}
function ready() {
  const s = win();
  play(s, "miss");
  play(s, "miss");
  assert.equal(s.judge?.step, "ready");
  return reload(s);
}

await test("通常STは当選・昇格権だけを先に抽選。最後のレバーまで赤・W・青を決めない", () => {
  let s = rush();
  let rolls = 0;
  const trigger = () => {
    rolls++;
    return 0.98;
  };
  assert(start(s, "cherry", trigger));
  assert.equal(rolls, 1);
  assert.equal(s.spin?.rush?.hold?.prize, "");
  assert.deepEqual(s.spin?.rush?.hold?.right, { floor: "bonus" });
  finish(s);
  const prior = s.left;
  while (s.hold) {
    // No type draw on the winning story's last stop, including a rare mark.
    assert(start(s, "bell", () => assert.fail("premature type draw")));
    assert.equal(s.spin?.event, "");
    assert.equal(s.spin?.attack, null);
    assert(stop(s, 1));
    s = reload(s);
    finish(s);
    assert.equal(s.left, prior);
  }
  assert.equal(s.verdict?.kind, "judge");
  assert.equal(s.bonusType, "");
  assert.equal(s.hits, 1);
  assert.equal(s.resume, prior - 1);
  assert.deepEqual(s.movies, {});
  const before = s.games;
  for (const expected of ["win", "live"] as const) {
    assert(maxBet(s));
    const inputs = s.totalIn;
    s = reload(s);
    assert(start(s, "bell", () => assert.fail("no type draw on this lever")));
    assert.equal(s.judge?.step, expected);
    assert.equal(s.judge?.kind, undefined);
    assert.equal(s.bonusNotice?.kind, expected === "win" ? "judge" : undefined);
    assert.equal(s.spin?.rush, null);
    for (const i of [2, 1, 0]) {
      assert(!decideJudge(s, () => assert.fail("cannot decide in flight")));
      assert(stop(s, i));
      s = reload(s);
    }
    assert.equal(s.hits, 1);
    assert.equal(s.totalIn, inputs);
    assert.equal(s.pay, 15);
    assert.equal(s.left, prior);
    assert.equal(s.judge?.kind, undefined);
    assert.equal(s.judge?.step, expected === "win" ? "win" : "ready");
  }
  assert.equal(s.games, before + 2);
  assert.equal(s.meters[1].judging, 1);
  assert.equal(s.meters[1].hits, 1);
  for (const [roll, expected] of [
    [0, "blue"],
    [0.5, "double"],
    [0.99, "bonus"],
  ] as const) {
    const t = reload(s);
    t.coins = 0;
    t.setting = 6;
    assert(!maxBet(t));
    assert(!broke(t));
    borrow(t);
    assert.equal(t.loan, 0);
    let draws = 0;
    const resolve = () => {
      draws++;
      return roll;
    };
    assert(!start(t, "", resolve));
    assert(decideJudge(t, resolve));
    assert(!decideJudge(t, resolve));
    assert.equal(draws, 1);
    assert.equal(t.judge?.kind, expected);
    assert.equal(t.lastClip, expected);
    assert.equal(t.coins, 0);
    assert.equal(t.pay, 0);
    assert.equal(t.spin, null);
    assert.equal(t.lastRole, "");
    assert(!stop(t, 2));
    assert.equal(t.totalIn, s.totalIn);
    assert.equal(t.totalOut, s.totalOut);
    assert.equal(t.games, s.games);
    assert.equal(t.left, expected === "bonus" ? 100 : 0);
    assert.equal(t.meters[1].judging, 0);
    assert.equal(t.meters[1][expected === "bonus" ? "red" : expected], 1);
    assert.equal(t.meters[1].hits, 1);
    assert.equal(t.meters[6], undefined);
    const restored = reload(t);
    assert.deepEqual(restored.judge, t.judge);
    assert.deepEqual(restored.positions, sevenPositions(expected));
    assert.deepEqual(
      restored.centers,
      restored.positions.map((p, i) => symbolAt(i, p)),
    );
    assert(!decideJudge(restored, resolve));
    assert.equal(draws, 1);
    assert(broke(restored));
    borrow(restored);
    assert.equal(restored.coins, 500);
  }
});

await test("昇格時にも青7は確定させない。通常・W保証・2段階優遇に3種類以外はない", () => {
  const source = ready();
  for (const [floor, boost, chance, red] of [
    ["bonus", undefined, 133, 407],
    ["double", undefined, 133, 0],
    ["double", 1, 500, 0],
    ["double", 2, 750, 0],
  ] as const) {
    const counts = { blue: 0, double: 0, bonus: 0 };
    for (let i = 0; i < 1000; i++) {
      const s = structuredClone(source);
      assert(s.judge);
      Object.assign(s.judge, { floor, boost });
      assert(decideJudge(s, () => (i + 0.5) / 1000));
      const kind = s.judge.kind;
      assert(kind);
      counts[kind]++;
    }
    assert.deepEqual(counts, {
      blue: chance,
      double: 1000 - chance - red,
      bonus: red,
    });
  }
});

await test("7判定からの各ボーナスは枚数決定分も含め実際の払い出しとG数で記録し、ST残数が戻る", () => {
  for (const [roll, kind] of [
    [0.99, "bonus"],
    [0.5, "double"],
    [0, "blue"],
  ] as const) {
    let s = ready();
    assert(decideJudge(s, () => roll));
    const { games, totalOut, totalIn } = s;
    assert.equal(s.bonusType, kind);
    if (kind === "double") {
      assert(start(s, "", () => 0.5));
      while (s.amount) assert(pushAmount(s));
      assert.equal(s.left, 275);
    }
    if (kind === "blue") {
      play(s, "bell", 0.99);
      play(s, "miss", 0.99);
      play(s, "common", 0);
      play(s, "bell", 0);
      assert.equal(s.left, 440);
      assert.equal(s.bonusProgress?.paid, 45);
      assert.equal(s.bonusProgress?.games, 4);
    }
    s = reload(s);
    assert.equal(s.judge?.step, kind === "bonus" ? "seven" : undefined);
    const payout = s.left;
    const allocated = s.games - games;
    assert(start(s, "bell", () => 0));
    assert(stop(s, 2)); // deliberately miss the first guided payout
    finish(s);
    assert.equal(s.pay, 0);
    while (s.mode === "bonus") play(s, "bell");
    const turns = allocated + Math.ceil(payout / 15);
    assert.equal(s.games - games, turns);
    assert.equal(s.totalIn - totalIn, turns * 3);
    assert.equal(s.left, 31);
    assert.equal(s.phase, "main");
    assert.equal(s.hits, 1);
    assert.equal(s.chain, 1);
    assert.deepEqual(reload(s).bonusResult, {
      kind,
      clip: kind,
      games: turns,
      paid: s.totalOut - totalOut,
    });
    assert.equal(
      s.totalOut - totalOut,
      (turns - allocated - 1) * 15 + (kind === "blue" ? 45 : 0),
    );
    const meter = totalMeter(s.meters);
    assert.equal(meter.bonusGames, turns);
    assert.equal(meter.bonusPaid, s.totalOut - totalOut);
    assert.equal(meter.mistakes, 1);
    assert.equal(meter.games, s.games);
    assert.equal(meter.spent, s.totalIn);
  }
});

await test("強制回転途中で本番に移るときは賭けを維持し、当該レバーの加算だけを取り消す", () => {
  for (const step of ["win", "live", "blue"] as const) {
    let s = win();
    if (step !== "win") play(s, "miss");
    if (step === "blue") {
      play(s, "miss");
      assert(decideJudge(s, () => 0));
      play(s, "common", 0.99);
      assert.equal(s.amount?.value, 200);
    }
    const games = s.games;
    assert(start(s, "bell", () => 0.99));
    const paid = s.totalIn;
    assert(stop(s, 2));
    assert(stop(s, 0));
    lockCabinet(s);
    s = reload(s);
    assert.equal(s.spin, null);
    assert.equal(s.games, games);
    assert(s.bet);
    assert.equal(s.judge?.kind, undefined);
    if (step === "blue") assert.equal(s.amount?.value, 200);
    assert(start(s, "", () => 0.99));
    assert.equal(reload(s).spin?.role, "miss");
    if (step === "blue") assert.equal(s.amount?.value, 250);
    else assert.equal(s.judge?.step, step);
    finish(s);
    assert.equal(s.totalIn, paid);
    assert.equal(s.games, games + 1);
    assert.equal(s.hits, 1);
    if (step === "blue") assert.equal(s.amount?.value, 400);
    else assert.equal(s.judge?.step, step === "win" ? "win" : "ready");
    assert.deepEqual(reload(s).judge, s.judge);
  }
});

await test("未確定の種類・余計な当選情報、途中消失、W未満への降格や矛盾した7は復元しない", () => {
  const s = ready();
  for (const edit of [
    { kind: "blue" },
    { step: "live" },
    { step: "win" },
    { step: "seven" },
    { floor: "blue" },
    { middle: true },
    { boost: 1 },
    { floor: "double", boost: 3 },
    { setting: 9 },
    { next: "blue" },
  ]) {
    const t = structuredClone(s);
    Object.assign(t.judge!, edit);
    assert.throws(() => reload(t));
  }
  for (const u of [win(), ready()]) {
    u.judge = null;
    assert.throws(() => reload(u));
  }
  const mid = rush();
  play(mid, "strong");
  assert(start(mid, "miss"));
  assert(mid.spin?.rush?.hold);
  mid.spin.rush = { final: true };
  assert.throws(() => reload(mid));
  const v = rush();
  play(v, "middleCherry");
  while (v.hold && v.hold.left > 1) play(v, "miss");
  assert(start(v, "miss"));
  assert(v.spin?.rush?.right);
  delete v.spin.rush.right;
  assert.throws(() => reload(v));
  const t = ready();
  assert(decideJudge(t, () => 0.99));
  t.judge!.floor = "double";
  assert.throws(() => reload(t));
  t.judge!.floor = "bonus";
  t.positions[0] = 0;
  assert.throws(() => reload(t));
  const old = initial();
  for (const key of ["judge", "amount", "amountResult"])
    Reflect.deleteProperty(old, key);
  assert.deepEqual(reload(old), initial());
});

await test("通常と上位の青7は解禁映像だけを変え、同じ新規の枚数決定へ進む", () => {
  for (const upper of [true, false]) {
    const s = rush();
    s.upper = upper;
    // A V trigger at 0.001 and a miss at 0.99 both use the normal role table.
    play(s, "", 0.001);
    while (s.hold) play(s, "", 0.99);
    assert.equal(s.verdict?.kind, "judge");
    play(s, "", 0.99);
    play(s, "", 0.99);
    assert.deepEqual(s.movies, {});
    assert(decideJudge(s, () => 0));
    assert.equal(s.forced, 0);
    assert.equal(s.bonusType, "blue");
    assert.equal(s.lastClip, "blue");
    assert.equal(s.meters[1].blue, 1);
    assert.equal(s.meters[1].premium, 0);
    assert.deepEqual(reload(s).movies, { [upper ? "premium" : "blue"]: 1 });
    assert(start(s, "", () => 0.99));
    assert.equal(s.amount?.kind, "blue");
    assert.equal(s.amount?.value, 50);
    assert.equal(s.attack, null);
  }
});

await test("STの途中に共通ベルを揃えても当選権が消えず、共通ベル分だけ精算する", () => {
  const s = rush();
  play(s, "strong");
  const length = s.hold?.left;
  assert(length);
  const paid = s.totalOut;
  for (let i = 0; i < length; i++) play(s, "common");
  assert.equal(s.totalOut - paid, 15 * length);
  assert.equal(s.hits, 1);
  assert.equal(s.verdict?.kind, "judge");
  assert.equal(s.judge?.step, "win");
});

await test("青7の強制開始295枚・300枚は初回の本番引き継ぎで取り消し、元の賭けを戻す", () => {
  for (const outcome of ["cross", "miss", "replay", "common"]) {
    const { plan } = describe("judge", {
      kind: "blue",
      outcome,
      lever: "5",
      first: "10",
      second: "20",
    });
    assert(plan?.zone === "judge" && plan.kind === "blue");
    for (const stops of [0, 1, 2]) {
      let s = ready();
      assert(decideJudge(s, () => 0));
      assert(maxBet(s));
      const { games, coins, totalIn, history } = s;
      assert(start(s, plan.role, () => 0.98));
      previewAmount(s, plan);
      for (let i = 0; i < stops; i++) assert(stop(s, i));
      s = reload(s);
      assert.equal(
        s.amount?.value,
        (outcome === "cross" ? 295 : 300) + [5, 15, 35][stops],
      );
      lockCabinet(s);
      s = reload(s);
      assert.equal(s.amount?.value, 0);
      assert.equal(s.spin, null);
      assert(s.bet);
      assert.deepEqual(s.history, history);
      assert.equal(s.games, games);
      play(s, "", 0.98);
      assert.equal(s.amount?.value, 200);
      assert.equal(s.amountResult, null);
      assert.equal(s.games, games + 1);
      assert.equal(s.totalIn, totalIn);
      assert.equal(s.coins, coins);
    }
  }
});

await test("青7で自然に貯めた295枚・300枚とリプレイは強制途中の本番引き継ぎでも残る", () => {
  for (const expected of [295, 300]) {
    let s = ready();
    assert(decideJudge(s, () => 0));
    play(s, "", 0.98);
    const rolls = [0.1, 0.41, 0.41, 0.41, expected === 295 ? 0.31 : 0.41];
    assert(start(s, "", () => rolls.shift() ?? assert.fail("unexpected draw")));
    assert.equal(s.spin?.role, "replay");
    finish(s);
    assert.equal(s.bonusProgress?.games, 2);
    assert.equal(s.amount?.value, expected);
    assert(s.replay);
    const { games, coins, totalIn } = s;
    assert(start(s, "bell", () => 0.98));
    assert(stop(s, 2));
    s = reload(s);
    lockCabinet(s);
    s = reload(s);
    assert.equal(s.amount?.value, expected);
    assert(s.replay);
    assert(!s.bet);
    play(s, "", 0.98);
    assert.equal(s.games, games + 1);
    assert.equal(s.totalIn, totalIn);
    assert.equal(s.coins, coins);
    assert.equal((s.amount ?? s.amountResult)?.value, expected + 200);
    assert.equal(!!s.amountResult, expected === 300);
  }
});
