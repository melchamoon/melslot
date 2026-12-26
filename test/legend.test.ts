import {
  dice,
  finishDriveJudge,
  flyDrive,
  malformed,
  snapshot,
} from "./support.ts";
import type { GameState, Flag } from "../src/engine/types.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { initial, start, stop, borrow, maxBet } from "../src/engine/game.ts";
import { progress } from "../src/skills/progress.ts";
import { decideJudge, openJudge } from "../src/engine/live-judge.ts";
import {
  climbGames,
  climbTop,
  comebackGames,
  drawClimb,
  flyOn,
  leastGain,
  leastMoonGain,
  openClimb,
} from "../src/engine/climb.ts";
import { commonBellShare, drawRole } from "../src/engine/draw-role.ts";
import { lotteryRole } from "../src/engine/rules.ts";
import { sum } from "../src/engine/sky.ts";
import { currentLegend, extraNote, flightOver } from "../src/engine/legend.ts";
import { climbZone } from "../src/sky/climb.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
function round(s: GameState, role: Flag | "", r = 0.21) {
  borrow(s);
  assert(start(s, role, () => r));
  for (const n of s.spin!.nav || [1, 0, 2]) assert(stop(s, n));
}
await test("停止ごとに上乗せし、10G後の小役で続き、ハズレと押し順ベルで払い出しへ。セーブも復元", () => {
  for (const last of ["miss", "bell"] as const) flight(last);
});
function flight(last: Flag) {
  let s = initial();
  round(s, "legend");
  assert.equal(s.lastClip, "legend");
  assert(s.upper);
  assert.equal(s.hits, 1);
  assert.equal(s.at, 1);
  assert.equal(s.left, climbGames);
  assert.equal(s.legends, 1);
  round(s, "miss");
  assert.equal(s.left, climbGames);
  assert.equal(s.legend!.total, 0);
  finishDriveJudge(s);
  const rng = dice(3);
  let games = 0;
  const certain: Flag[] = ["miss", "replay", "chance", "cherry", "melon"];
  certain.push("strong", "bell", "common", "middleCherry", "miss");
  assert.equal(certain.length, climbGames);
  for (const flag of [
    ...certain,
    "common",
    "replay",
    "cherry",
    last,
  ] as const) {
    const { total } = s.legend!;
    const left = s.left;
    borrow(s);
    // The last miss must not bring them back.
    assert(start(s, flag, games < 13 ? rng : () => 0.5));
    const { gains, ends } = s.legend!.climb!.turn!;
    if (left) assert(sum(gains) >= leastGain);
    for (const [i, reel] of (s.spin!.nav ?? [2, 1, 0]).entries()) {
      assert(stop(s, reel));
      s = reload(s);
      assert.equal(s.legend!.total, total + sum(gains.slice(0, i + 1)));
    }
    assert.equal(s.legend!.value, sum(gains));
    games++;
    assert.equal(ends, games === 14);
    if (!ends) assert.equal(s.left, Math.max(0, climbGames - games));
  }
  const { total } = s.legend!;
  assert(total >= climbGames * leastGain);
  assert.equal(s.legend!.gains, 13);
  assert.equal(s.mode, "bonus");
  assert.equal(s.left, total);
  assert(flightOver(s));
  round(s, "cherry");
  assert.equal(s.legend!.climb, undefined);
  assert.equal(s.left, total + 30);
  round(s, "strong", 0.71);
  assert.equal(s.left, total + 330);
  while (s.mode === "bonus") round(s, "bell");
  assert(!currentLegend(s));
  assert.equal(s.legend, null);
  assert.equal(s.points, 0);
  assert.equal(s.totalOut - s.totalIn + 500, s.coins - s.loan);
}
await test("DUAL BONUSの払い出し中にレア役が上乗せする枚数", () => {
  for (const role of ["melon", "cherry"] as const)
    assert.deepEqual(
      [0.01, 0.625, 0.875].map((r) => extraNote(role, r)),
      [30, 50, 100],
    );
  assert.equal(extraNote("strong", 0.4999), 100);
  assert.equal(extraNote("chance", 0), 0);
});
await test("飛行中のベルは通常時と同じで、ナビを出さない。正解の押し順だけ15枚", () => {
  for (const order of [
    [0, 1, 2],
    [2, 1, 0],
    [2, 0, 1],
  ]) {
    const s = initial();
    round(s, "legend");
    round(s, "miss");
    finishDriveJudge(s);
    borrow(s);
    assert(start(s, "bell", () => 0.5));
    assert.equal(s.spin!.nav, null);
    const { penalty } = s;
    for (const reel of order) assert(stop(s, reel));
    assert.equal(s.pay, order.join() === "2,0,1" ? 15 : 1);
    // Stops add medals here in any order, so none of them is held back.
    assert.equal(s.penalty, penalty);
  }
});
await test("レア役はそのゲームで上昇し、もともと上昇するゲームなら1つ蓄える", () => {
  const rng = dice(5);
  for (let stage = 2; stage < climbTop; stage++) {
    // The first roll decides whether they climb without the rare role.
    for (const [roll, stock, kept] of [
      [0.999, 0, 0],
      [0, 0, 1],
      [0.999, 1, 1],
      [0, 1, 2],
    ]) {
      const climb = { ...openClimb(), stage, stock };
      let first = true;
      climb.turn = drawClimb(climb, 2, "cherry", () => {
        if (!first) return rng();
        first = false;
        return roll;
      });
      assert(climb.turn.rise);
      flyOn(climb, 2);
      assert.equal(climb.stock, kept);
      assert.equal(climb.stage, stage + 1);
    }
    // A stock is spent only by a game that would not climb.
    for (const [roll, used] of [
      [0.999, -1],
      [0, 0],
    ]) {
      const climb = { ...openClimb(), stage, stock: 1 };
      const turn = drawClimb(climb, 2, "miss", () => roll);
      assert(turn.rise);
      assert.equal(turn.stock, used);
    }
  }
  const first = openClimb();
  first.turn = drawClimb(first, climbGames, "melon", rng);
  assert(first.turn.rise, "the first game leaves the clouds");
  assert.equal(first.turn.stock, 1);
});
await test("最終ゲームのレア役は上昇も蓄えもせず、1段上のテーブルで加える", () => {
  // Each roll gives different medals in the table of the layer itself. The
  // table of the moon is the last one.
  for (const [stage, roll, medals] of [
    [2, 0, 100],
    [3, 0.6, 200],
    [4, 0, 200],
    [5, 0.6, 300],
    [6, 0.6, 300],
  ])
    for (const left of [1, 0])
      for (const stock of [0, 1]) {
        const climb = { ...openClimb(), stage, stock };
        const turn = drawClimb(climb, left, "melon", () => roll);
        assert(!turn.rise);
        assert.equal(turn.stock, 0);
        assert.equal(turn.gains[2], medals);
      }
});
await test("終わるかもしれないゲームでは上昇せず、蓄えがあれば1段上のテーブルで加える", () => {
  const rng = dice(9);
  for (let stage = 2; stage < climbTop; stage++)
    for (const left of [1, 0]) {
      const mean = (climb: { stage: number; stock: number }) => {
        let medals = 0;
        for (let i = 0; i < 4000; i++) {
          const turn = drawClimb(
            { ...openClimb(), ...climb },
            left,
            "bell",
            rng,
          );
          assert(!turn.rise);
          assert.equal(turn.stock, 0);
          assert(sum(turn.gains) >= leastGain);
          if (!left) assert.equal(sum(turn.gains.slice(0, 2)), 0);
          medals += sum(turn.gains);
        }
        return medals / 4000;
      };
      const lent = mean({ stage, stock: 1 });
      assert(Math.abs(lent / mean({ stage: stage + 1, stock: 0 }) - 1) < 0.08);
      // After the ten games the best tables meet the limit of 100.
      assert(lent > (left ? 1.15 : 1.03) * mean({ stage, stock: 0 }));
    }
});
await test("月では停止ごとに上乗せして1ゲーム100枚以上、10ゲームのあとは第3停止だけで加える", () => {
  const rng = dice(6);
  const climb = { ...openClimb(), stage: climbTop };
  for (const left of [climbGames, 1, 0])
    for (let i = 0; i < 1000; i++) {
      const rare = i % 4 === 0;
      const role = rare ? "melon" : "bell";
      const { gains, rise } = drawClimb(climb, left, role, rng);
      assert(!rise);
      if (left) assert(gains[0] >= 30 && gains[1] >= 30);
      else assert.deepEqual(gains.slice(0, 2), [0, 0]);
      assert(sum(gains) >= leastMoonGain);
      if (rare) assert(gains[2] >= 200);
      else if (!left) assert.equal(gains[2], 100);
    }
});
await test("1回の停止で加えるのは、レア役なしで100枚、レア役で300枚まで", () => {
  const rng = dice(7);
  for (const [role, most] of [
    ["bell", 100],
    ["melon", 300],
  ] as const) {
    let highest = 0;
    for (let stage = 1; stage <= climbTop; stage++)
      for (const left of [climbGames, 1, 0])
        for (let i = 0; i < 2000; i++) {
          const climb = { ...openClimb(), stage, stock: i % 2 };
          const { gains } = drawClimb(climb, left, role, rng);
          assert(Math.max(gains[0], gains[1]) <= 100);
          highest = Math.max(highest, gains[2]);
        }
    assert.equal(highest, most);
  }
});
await test("レア役は、どの高さのどのゲームでもほかの役より多く加える", () => {
  const rng = dice(8);
  const mean = (stage: number, left: number, role: "bell" | "melon") => {
    const climb = { ...openClimb(), stage };
    let medals = 0;
    for (let i = 0; i < 4000; i++)
      medals += sum(drawClimb(climb, left, role, rng).gains);
    return medals / 4000;
  };
  for (let stage = 1; stage <= climbTop; stage++)
    for (const left of stage > 1 ? [climbGames, 1, 0] : [climbGames])
      assert(mean(stage, left, "melon") > 1.25 * mean(stage, left, "bell"));
});
// A bell with a stop order is a miss in every draw.
function drawnRole(rng: () => number) {
  const role = drawRole(rng());
  const common = role === "bell" && rng() < commonBellShare(1);
  return lotteryRole({ role, common });
}
await test("1回の飛行は500枚以上で平均1000枚、月に着くのは4回に1回", () => {
  const rng = dice(1000);
  const flights = 40_000;
  let medals = 0;
  let moons = 0;
  for (let i = 0; i < flights; i++) {
    const climb = openClimb();
    let left = climbGames;
    let total = 0;
    for (let over = false; !over;) {
      const role = drawnRole(rng);
      const turn = (climb.turn = drawClimb(climb, left, role, rng));
      total += sum(turn.gains);
      left = flyOn(climb, left);
      over = turn.ends && !turn.returns;
    }
    assert(total >= 500);
    medals += total;
    if (climb.stage === climbTop) moons++;
  }
  assert(Math.abs(medals / flights - 1000) < 15, String(medals / flights));
  assert(Math.abs(moons / flights - 0.25) < 0.015, String(moons / flights));
});
await test("復活は、終わったように見せてから3G続ける", () => {
  const s = initial();
  round(s, "legend");
  round(s, "miss");
  finishDriveJudge(s);
  while (s.left) round(s, "bell");
  const { total } = s.legend!;
  round(s, "miss", 0.01);
  assert(flightOver(s));
  assert.equal(s.mode, "legend");
  assert.equal(s.left, comebackGames);
  assert.equal(s.legend!.total, total);
  const t = reload(s);
  for (let left = comebackGames; left; left--) {
    assert.equal(t.left, left);
    round(t, "miss");
    assert(t.legend!.value >= leastGain);
  }
  assert.equal(t.left, 0);
  round(t, "miss", 0.98);
  assert.equal(t.mode, "bonus");
  assert.equal(t.left, t.legend!.total);
});
await test("残りゲーム数は最後のゲームを止め終えても0Gのままで、次のレバーでEXTRAに変わる", () => {
  const s = initial();
  round(s, "legend");
  round(s, "miss");
  finishDriveJudge(s);
  const shown = () => {
    const act = climbZone.read(reload(s));
    assert(act && "left" in act.view && "extra" in act.view);
    return act.view.extra ? "EXTRA" : String(act.view.left) + "G";
  };
  assert.equal(shown(), climbGames + "G");
  /** What the glass says from the lever on, and after the third stop. */
  const game = (role: Flag, r?: number) => {
    borrow(s);
    assert(start(s, role, () => r ?? 0.21));
    const said = [shown()];
    for (const reel of s.spin!.nav ?? [1, 0, 2]) {
      assert(stop(s, reel));
      said.push(shown());
    }
    assert.equal(new Set(said).size, 1, said.join());
    return said[0];
  };
  for (let left = climbGames; left--;) assert.equal(game("common"), left + "G");
  assert.equal(game("common"), "EXTRA");
  assert.equal(game("cherry"), "EXTRA");
  // A false end, and the three games of the comeback.
  assert.equal(game("miss", 0.01), "EXTRA");
  assert.equal(s.left, comebackGames);
  for (let left = comebackGames; left--;)
    assert.equal(game("miss"), left + "G");
  assert.equal(game("common"), "EXTRA");
});
await test("DUAL DRIVEの予感はDUAL BONUS最終Gの再演にも適用する", () => {
  const s = initial();
  round(s, "legend");
  round(s, "miss");
  finishDriveJudge(s);
  flyDrive(s);
  s.left = 15;
  for (const [lv, rate] of [1 / 32, 0.05, 0.07, 0.1].entries()) {
    if (lv) progress(s).levels.dualDriveUp = lv;
    for (const r of [rate - 0.00001, rate]) {
      const t = structuredClone(s);
      assert(start(t, "bell", () => r));
      assert.equal(t.spin?.repeat, r < rate);
      assert(t.spin?.nav);
      for (const reel of t.spin.nav) assert(stop(t, reel));
      assert.equal(t.legends, r < rate ? 2 : 1);
    }
  }
});
await test("押し順ミスでも特化ゾーンの再演抽選を失わない", () => {
  const s = initial();
  round(s, "legend");
  round(s, "miss");
  finishDriveJudge(s);
  flyDrive(s);
  s.left = 15;
  start(s, "bell", () => 0);
  for (const n of [2, 0, 1]) stop(s, n);
  assert.equal(s.pay, 1);
  assert.equal(s.left, climbGames);
  assert.equal(s.legends, 2);
  assert.equal(s.hits, 2);
  assert.equal(s.at, 1);
  assert.equal(s.top, 1);
  assert.equal(s.legend!.total, 0);
  assert.equal(s.bonusResult?.kind, "legend");
  const encore = reload(s);
  round(encore, "bell", 0);
  assert.equal(encore.bonusResult, null);
  assert.equal(encore.bonusNotice?.kind, "legend");
  assert.equal(encore.left, climbGames);
  assert.equal(encore.legend?.gains, 0);
  const t = reload(encore);
  assert(openJudge(t));
  assert.equal(t.judge?.step, "ready");
  assert(decideJudge(t));
  assert(start(t, "bell", () => 0));
  for (const reel of [2, 0, 1]) assert(stop(t, reel));
  assert.equal(t.legend?.gains, 1);
  assert.equal(t.left, climbGames - 1);
  assert.equal(t.legends, 2);
  assert.equal(t.hits, 2);
});
await test("中段チェリー直撃と上位CZ成功からLIVE JUDGEに進む", () => {
  for (const mode of ["normal", "cz", "extra"] as const) {
    const s = { ...initial(), mode, left: 1 };
    assert(start(s, "", () => 0));
    assert.equal(s.spin!.role, "middleCherry");
    assert.equal(s.spin!.event, "");
    assert.equal(s.spin!.pledge, mode === "normal" ? "legend" : undefined);
    for (const i of [1, 0, 2]) assert(stop(s, i));
    if (mode === "normal") {
      while (s.pledge) round(s, "miss");
    } else for (let i = 0; i < 4; i++) round(s, "miss");
    assert.equal(s.mode, "legend");
    assert.equal(s.judge?.drive, true);
    assert(start(s, "", () => 0.5));
    assert.equal(s.spin!.role, "bell");
    assert.equal(s.spin!.value, undefined);
    for (const i of s.spin!.nav ?? [0, 1, 2]) assert(stop(s, i));
    assert.equal(s.legend?.total, 0);
    assert(openJudge(s));
  }
  for (const [upgrade, destination] of [
    [0.42, "rush"],
    [0.018, "legend"],
  ] as const) {
    const s: GameState = { ...initial(), left: 1, mode: "extra" };
    s.run = { part: 3, clear: false, locked: false, drive: false };
    const rolls = [0.006, 0.8, upgrade];
    assert(start(s, "", () => rolls.shift() ?? 0.8));
    assert.equal(s.spin?.role, "cherry");
    assert.equal(s.run?.clear, true);
    for (const reel of [0, 1, 2]) assert(stop(s, reel));
    assert.equal(s.mode, destination);
    assert.equal(s.judge?.drive, destination === "legend" ? true : undefined);
  }
});

await test("特化ゾーンの保存値に欠落、矛盾や未定義の枚数があれば拒否する", () => {
  const s = initial();
  round(s, "legend");
  round(s, "miss");
  finishDriveJudge(s);
  start(s, "strong", () => 0.3);
  const rejected = (fields: Record<string, unknown>) =>
    assert.throws(() => readTransfer(malformed({ s: { ...s, ...fields } })));
  const { legend, spin } = s;
  const { climb } = legend!;
  const turn = climb!.turn!;
  const climbing = (fields: object) => ({
    legend: { ...legend, climb: { ...climb, ...fields } },
  });
  assert.doesNotThrow(() => readTransfer(malformed({ s })));
  rejected({ left: climbGames + 1 });
  rejected({ legend: null });
  rejected({ upper: false });
  rejected({ spin: { ...spin, value: 100 } });
  rejected({ spin: { ...spin, repeat: true } });
  rejected(climbing({ turn: null }));
  rejected(climbing({ stage: 0 }));
  rejected(climbing({ stage: 7 }));
  rejected(climbing({ stock: -1 }));
  rejected(climbing({ turn: { ...turn, stock: 2 } }));
  rejected(climbing({ turn: { ...turn, gains: [10, 20] } }));
  rejected(climbing({ turn: { ...turn, gains: [10, 20, 126187] } }));
  rejected(climbing({ turn: { ...turn, ends: true } }));
  rejected(climbing({ turn: { ...turn, returns: true } }));
  for (const n of [0, 1, 2]) stop(s, n);
  flyDrive(s);
  rejected({ left: s.left + 10 });
  start(s, "chance", () => 0.4);
  rejected({ spin: { ...s.spin, value: 50 } });
  rejected({ spin: { ...s.spin, repeat: true } });
});
await test("7Gだった版の途中のセーブは、合計を保ったまま新しい飛行として続く", () => {
  const s = initial();
  round(s, "legend");
  round(s, "miss");
  finishDriveJudge(s);
  round(s, "bell");
  start(s, "strong", () => 0.3);
  const old = structuredClone(s);
  delete old.legend!.climb;
  Object.assign(old.legend!, { total: 450, gains: 3, value: 300 });
  Object.assign(old, { left: 4, driveResultPending: true });
  old.spin!.value = 300;
  const t = readTransfer(malformed({ s: old })).s;
  assert.equal(t.legend!.total, 450);
  assert.equal(t.left, 7);
  assert(!("driveResultPending" in t));
  for (const n of [0, 1, 2]) assert(stop(t, n));
  assert.equal(t.legend!.total, 750);
  assert.equal(t.left, 6);
  flyDrive(t);
  assert.deepEqual(reload(t).legend, t.legend);
});
function reload(s: GameState) {
  return readTransfer(writeTransfer(snapshot(s))).s;
}
await test("DUAL確定とJUDGEは10Gを消費せず、復元後も告知レバーで賭けない", () => {
  for (const flag of ["legend", "middleCherry"] as const) {
    let s = initial();
    round(s, flag, 0.01);
    while (s.pledge) round(s, "miss");
    const prize = s.verdict;
    assert.equal(prize?.kind, "legend");
    assert(start(s, "replay", () => assert.fail("確定Gの先行上乗せ")));
    assert.equal(s.spin!.value, undefined);
    for (const reel of [2, 1, 0]) {
      assert(stop(s, reel));
      s = reload(s);
      assert.deepEqual(s.bonusNotice, prize);
      assert.equal(s.left, climbGames);
      assert.equal(s.legend?.total, 0);
      assert.equal(s.legend?.gains, 0);
      assert.equal(s.judge?.step, "win");
    }
    const budget = [s.games, s.totalIn, s.totalOut, s.replay];
    assert(!start(s));
    assert(openJudge(s));
    s = reload(s);
    assert.equal(s.judge?.step, "ready");
    assert.equal(s.left, climbGames);
    assert.equal(s.legend?.total, 0);
    assert(!start(s));
    assert(decideJudge(s, () => assert.fail("当選を再抽選")));
    assert(!decideJudge(s));
    assert.deepEqual([s.games, s.totalIn, s.totalOut, s.replay], budget);
    s = reload(s);
    const spent = s.totalIn;
    assert(s.replay);
    assert(!maxBet(s));
    assert(start(s, "strong", () => 0.999));
    assert.equal(s.bonusNotice, null);
    assert.equal(s.totalIn, spent);
    assert.equal(s.spin!.value, undefined);
    assert.equal(s.spin!.verdict, undefined);
    const { gains, rise } = s.legend!.climb!.turn!;
    assert(rise, "the first game leaves the clouds");
    assert(stop(s, 1));
    s = reload(s);
    assert(!start(s, "miss"));
    assert(stop(s, 2));
    assert.equal(s.legend?.total, gains[0] + gains[1]);
    assert(stop(s, 0));
    assert.equal(s.left, climbGames - 1);
    assert.equal(s.legend?.total, sum(gains));
    assert.equal(s.legend?.climb?.stage, 2);
    assert.equal(s.legend?.gains, 1);
    assert.equal(s.hits, 1);
    assert(maxBet(s));
    s = reload(s);
    assert(start(s, "bell", () => 0));
    for (const n of [2, 0, 1]) assert(stop(s, n));
    assert.equal(s.left, climbGames - 2);
    assert.equal(s.legend?.gains, 2);
    assert.equal(s.totalIn, spent + 3);
  }
});

await test("残り1Gからの指定も確定画では消化せず、小役が続く間は飛び続ける", () => {
  const s = initial();
  round(s, "legend");
  s.left = 1;
  round(s, "common", 0);
  assert.equal(s.mode, "legend");
  assert.equal(s.pay, 15);
  assert.equal(s.left, 1);
  const t = reload(s);
  finishDriveJudge(t);
  assert.equal(t.left, 1);
  round(t, "common");
  assert.equal(t.legend?.gains, 1);
  for (const role of ["replay", "common"] as const) {
    assert.equal(t.left, 0);
    assert.equal(t.mode, "legend");
    const total: number = t.legend.total;
    round(t, role);
    assert(t.legend.total > total);
  }
  round(t, "miss");
  assert.equal(t.mode, "bonus");
  assert.equal(t.left, t.legend?.total);
});
