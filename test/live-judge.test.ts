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
import { decideJudge, openJudge } from "../src/engine/live-judge.ts";
import { sevenPositions, symbolAt } from "../src/engine/reels.ts";
import { totalMeter } from "../src/engine/counters.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { malformed, snapshot } from "./support.ts";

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
  assert(openJudge(s));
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
  assert.deepEqual(s.spin?.rush?.hold?.right, { floor: "bonus" });
  finish(s);
  const prior = s.left;
  while (s.hold) {
    // No type draw on the winning story's last stop, including a rare mark.
    assert(start(s, "common", () => assert.fail("premature type draw")));
    assert.equal(s.spin?.event, "");
    assert(stop(s, 1));
    s = reload(s);
    finish(s);
    assert.equal(s.left, prior);
  }
  assert.equal(s.verdict?.kind, "judge");
  assert.equal(s.bonusType, "");
  assert.equal(s.hits, 1);
  assert.equal(s.resume, prior - 1);
  const before = s.games;
  assert(maxBet(s));
  const inputs = s.totalIn;
  s = reload(s);
  assert(start(s, "common", () => assert.fail("no type draw on this lever")));
  assert.equal(s.judge?.kind, undefined);
  assert.equal(s.bonusNotice?.kind, "judge");
  assert.equal(s.spin?.rush, null);
  for (const i of [2, 1, 0]) {
    assert(!openJudge(s));
    assert(!decideJudge(s, () => assert.fail("cannot decide in flight")));
    assert(stop(s, i));
    s = reload(s);
    assert.equal(s.judge?.step, "win");
  }
  assert.equal(s.pay, 15);
  assert(openJudge(s));
  s = reload(s);
  assert.equal(s.judge?.step, "ready");
  assert.equal(s.judge.kind, undefined);
  assert.equal(s.hits, 1);
  assert.equal(s.totalIn, inputs);
  assert.equal(s.left, prior);
  assert.equal(s.games, before + 1);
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
    assert.equal(
      t.left,
      expected === "bonus" ? 100 : expected === "double" ? 200 : 0,
    );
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
  for (const [upper, floor, boost, chance, red] of [
    [false, "bonus", undefined, 60, 487],
    [false, "double", undefined, 60, 0],
    [true, "double", undefined, 50, 0],
    [false, "double", 1, 250, 0],
    [true, "double", 1, 250, 0],
    [false, "double", 2, 400, 0],
    [true, "double", 2, 400, 0],
  ] as const) {
    const counts = { blue: 0, double: 0, bonus: 0 };
    for (let i = 0; i < 1000; i++) {
      const s = structuredClone(source);
      s.upper = upper;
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
    if (kind === "double") assert.equal(s.left, 200);
    let deciding = 0;
    if (kind === "blue") {
      for (const flag of ["common", "miss", "common", "common"] as const)
        play(s, flag, 0.99);
      deciding = 4;
      while (!s.amountResult) {
        assert(deciding < 60);
        play(s, "miss");
        deciding++;
      }
      assert.equal(s.left, s.amountResult.value);
      assert.equal(s.bonusProgress?.paid, 45);
      assert.equal(s.bonusProgress?.games, deciding);
    }
    s = reload(s);
    assert.equal(s.judge?.step, kind === "blue" ? undefined : "seven");
    const payout = s.left;
    const allocated = s.games - games;
    assert.equal(allocated, deciding);
    assert(start(s, "bell", () => 0));
    assert(stop(s, 2)); // deliberately miss the first guided payout
    finish(s);
    assert.equal(s.pay, 1);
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
      (turns - allocated - 1) * 15 + 1 + (kind === "blue" ? 45 : 0),
    );
    const meter = totalMeter(s.meters);
    assert.equal(meter.bonusGames, turns);
    assert.equal(meter.bonusPaid, s.totalOut - totalOut);
    assert.equal(meter.mistakes, 1);
    assert.equal(meter.games, s.games);
    assert.equal(meter.spent, s.totalIn);
  }
});

await test("未確定の種類・余計な当選情報、途中消失、W未満への降格や矛盾した7は復元しない", () => {
  const s = ready();
  for (const edit of [
    { kind: "blue" },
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
  assert.throws(() => reload(old), /missing state field/);
});

await test("LIVE JUDGEに1ゲーム使っていた版の途中のセーブは、当選を保ったままレバー待ちから続く", () => {
  for (const drive of [false, true]) {
    const s = drive ? initial() : win();
    if (drive) play(s, "legend");
    assert(start(s, "miss", () => 0.98));
    assert(stop(s, 1));
    const old = structuredClone(s);
    old.bonusNotice = null;
    delete old.spin!.verdict;
    Object.assign(old.judge!, { step: "live" });
    const t = readTransfer(malformed({ s: old })).s;
    assert.deepEqual(t.judge, { ...s.judge, step: "ready" });
    assert.equal(t.spin, null);
    assert.deepEqual([t.coins, t.hits], [s.coins, s.hits]);
    assert(decideJudge(t, () => 0.99));
    assert.equal(t.mode, drive ? "legend" : "bonus");
    assert(start(reload(t), "miss", () => 0.98));
  }
});

await test("通常と上位の青7は同じ新規の枚数決定へ進む", () => {
  for (const upper of [true, false]) {
    const s = rush();
    s.upper = upper;
    // A V trigger at 0.001 and a miss at 0.99 both use the normal role table.
    play(s, "", 0.001);
    while (s.hold) play(s, "", 0.99);
    assert.equal(s.verdict?.kind, "judge");
    play(s, "", 0.99);
    assert(openJudge(s));
    assert(decideJudge(s, () => 0));
    assert.equal(s.forced, 0);
    assert.equal(s.bonusType, "blue");
    assert.equal(s.lastClip, "blue");
    assert.equal(s.meters[1].blue, 1);
    assert(start(s, "", () => 0.99));
    assert.equal(s.amount?.kind, "blue");
    assert.equal(s.amount?.value, 0);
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
