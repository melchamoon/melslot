import { decideJudge, openJudge } from "../src/engine/live-judge.ts";
import type { GameState, Flag, Instrument } from "../src/engine/types.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { initial, start, stop } from "../src/engine/game.ts";
import { level, rushDraw } from "../src/engine/rush.ts";

import { enterBonus, snapshot } from "./support.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
function round(s: GameState, flag: Flag | "", rng = () => 0.99) {
  assert(start(s, flag, rng));
  for (const i of s.spin!.nav || [0, 1, 2]) assert(stop(s, i));
}
function choose(s: GameState, roll = 0.99) {
  assert.equal(s.judge?.step, "win");
  round(s, "miss");
  assert.equal(s.bonusNotice?.kind, "judge");
  assert(openJudge(s));
  assert(decideJudge(s, () => roll));
}
function live(track: Instrument = "drum"): GameState {
  return { ...initial(), mode: "rush", phase: "main", left: 20, track };
}
await test("楽器対応役は必ずHOLDし、確定までG数を消費しない", () => {
  for (const [track, role] of [
    ["drum", "cherry"],
    ["guitar", "melon"],
  ] as const) {
    const s = live(track);
    round(s, role, () => 0.99999);
    assert.equal(s.left, 20);
    assert.equal(s.pay, role === "cherry" ? 2 : 5);
    for (let remaining = 4; remaining > 1; remaining--) {
      assert.equal(s.hold!.left, remaining);
      round(s, "miss");
      assert.equal(s.left, 20);
    }
    assert.equal(s.hold!.left, 1);
    round(s, "miss");
    assert.equal(s.mode, "rush");
    assert.equal(s.hold, null);
    assert.equal(s.resume, 19);
    assert.equal(s.hits, 1);
    assert.equal(s.verdict?.kind, "judge");
    assert.equal(s.lastRole, "miss");
    assert(start(s, "bell", () => 0.99));
    assert.deepEqual(s.centers, [7, 7, 7]);
  }
});
await test("HOLD中の強セッション目でダブルへ昇格", () => {
  const s = initial();
  round(s, "hold");
  round(s, "strong");
  assert.equal(s.hold!.right?.floor, "double");
  for (let i = s.hold!.left; i > 0; i--) round(s, "miss");
  choose(s);
  assert.equal(s.lastClip, "double");
  assert.equal(s.bonusType, "double");
  assert.equal(s.left, 200);
});
await test("一時STランプとWを外れHOLDで失わず、次のボーナスでまとめて消灯", () => {
  const s = live();
  s.stLamps = [1, 0, 2, 1];
  s.doubleNext = true;
  round(s, "replay");
  assert.equal(level(s, 0), 1);
  assert(s.hold);
  assert(!s.hold.right);
  for (let i = s.hold.left; i > 0; i--) round(s, "miss");
  assert.equal(s.left, 20);
  // The failure card's game spends the story's single game.
  round(s, "miss");
  assert.equal(s.left, 19);
  assert(s.doubleNext);
  assert.deepEqual(s.stLamps, [1, 0, 2, 1]);
  round(s, "cherry", () => 0.99999);
  for (let i = 0; i < 4; i++) round(s, "miss");
  assert(s.doubleNext);
  choose(s);
  assert.equal(s.bonusType, "double");
  assert(!s.doubleNext);
  assert.deepEqual(s.stLamps, [0, 0, 0, 0]);
  assert.equal(level(s, 1), 2);
});
await test("上位は常にチェリーとスイカがVで、当選は200枚以上", () => {
  const s = live();
  s.upper = true;
  assert.equal(level(s, 1), 2);
  assert.equal(level(s, 2), 2);
  round(s, "melon", () => 0.99999);
  for (let i = 0; i < 4; i++) round(s, "miss");
  choose(s);
  assert.equal(s.bonusType, "double");
  assert.equal(s.left, 200);
});

await test("レベルごとに100等分して変換・ボーナス・フェイクを検算", () => {
  for (const [role, part, display, wins] of [
    ["replay", 0, 40, [12, 30, 100]],
    ["cherry", 1, 100, [48, 60, 100]],
    ["melon", 2, 100, [48, 60, 100]],
    ["chance", 3, 70, [24, 36, 100]],
    ["strong", 3, 100, [100, 100, 100]],
  ] as const) {
    const s = live(role === "cherry" ? "guitar" : "drum");
    for (const [lv, expected] of wins.entries()) {
      s.stLamps[part] = lv;
      const draws = Array.from({ length: 100 }, (_, i) =>
        rushDraw(s, role, () => (i + 0.5) / 100),
      );
      assert.equal(draws.filter((d) => d?.hold).length, lv ? 100 : display);
      assert.equal(draws.filter((d) => d?.hold?.right).length, expected);
    }
  }
  for (const role of ["bell", "miss"] as const)
    assert.equal(
      rushDraw(live(), role, () => 0),
      null,
    );
});

await test("プロローグBONUSのSTランプを初回20Gへ継承し、前半50Gのあと後半10Gでは全ランプを点灯", () => {
  const s = initial();
  round(s, "at");
  assert.equal(s.left, 100);
  round(s, "miss");
  s.points = 195;
  // The red gift at 200pt always holds an ST lamp. It opens after the last payout.
  round(s, "strong", () => 0.45);
  assert.equal(s.left, 100);
  assert.deepEqual(s.stLamps, [0, 0, 0, 0]);
  for (let i = 0; i < 7; i++) round(s, "bell");
  assert.equal(s.phase, "intro");
  assert.equal(s.left, 20);
  assert.equal(
    s.stLamps.reduce((a, b) => a + b),
    1,
  );
  enterBonus(s, "bonus");
  assert.deepEqual(s.stLamps, [0, 0, 0, 0]);
  for (let i = 0; i < 7; i++) round(s, "bell", () => 0.5);
  assert.equal(s.left, 50);
  assert.equal(s.phase, "main");
  for (let i = 0; i < 50; i++) round(s, "miss");
  assert.equal(s.left, 10);
  assert.equal(s.phase, "st");
  const lamps = () => [0, 1, 2, 3].map((i) => level(s, i));
  assert.deepEqual(lamps(), [1, 1, 2, 1]);
  s.upper = true;
  assert.deepEqual(lamps(), [1, 2, 2, 1]);
  round(s, "miss");
  round(s, "replay", () => 0.25);
  assert.equal(s.hold?.left, 2);
  assert(!s.hold?.right);
  assert.equal(s.left, 9);
  round(s, "miss");
  round(s, "cherry");
  choose(s);
  assert.equal(s.bonusType, "double");
  assert.equal(s.resume, 10);
  assert.equal(s.left, 200);
});

await test("HOLD 1・2Gともに再変換せず、書き換え・昇格後の役とボーナスを別に精算", () => {
  const s = live();
  assert(start(s, "replay", () => 0.12));
  assert.equal(s.spin?.rush?.hold?.left, 2);
  for (const i of [1, 0, 2]) stop(s, i);
  assert.equal(s.hold?.right, undefined);
  assert.equal(s.verdict, null);
  assert.equal(s.left, 20);
  assert(start(s, "cherry", () => 0.99));
  assert.equal(s.spin?.rush?.hold?.right?.floor, "bonus");
  for (const i of [0, 1, 2]) stop(s, i);
  assert.equal(s.left, 20);
  assert.equal(s.hold?.left, 1);
  assert.equal(s.verdict, null);
  assert(start(s, "strong", () => 0.99));
  assert.equal(s.spin?.rush?.right?.floor, "double");
  assert.equal(s.spin?.role, "strong");
  stop(s, 0);
  const t = readTransfer(writeTransfer(snapshot(s))).s;
  for (const i of [1, 2]) stop(t, i);
  assert.equal(t.pay, 1);
  assert.equal(t.resume, 19);
  assert.equal(t.judge?.floor, "double");
  assert.equal(t.lastRole, "strong");
  assert.equal(t.verdict?.kind, "judge");
  assert.deepEqual(t.positions, [11, 11, 3]);
  choose(t);
  assert.equal(t.bonusType, "double");
  assert.equal(t.left, 200);
});
await test("最終HOLDで取りこぼしても付与・昇格・VとAT残数を維持", () => {
  const s = live();
  s.hold = { left: 1, part: 0, total: 2, peak: 1, move: 1, story: "count" };
  s.stLamps[2] = 2;
  const t = structuredClone(s);
  assert(start(s, "melon", () => 0.45));
  assert(start(t, "melon", () => 0.45));
  for (const i of [0, 1, 2]) {
    stop(s, i);
    stop(t, i, 0);
  }
  assert.equal(s.pay, 5);
  assert.equal(t.pay, 0);
  assert.equal(s.coins - t.coins, 5);
  assert.equal(s.lastRole, "melon");
  assert.equal(t.lastRole, "miss");
  for (const k of [
    "resume",
    "verdict",
    "judge",
    "left",
    "hits",
    "replay",
  ] as const)
    assert.deepEqual(t[k], s[k]);
  assert.equal(s.verdict?.kind, "judge");
  assert.equal(s.judge?.floor, "bonus");
  assert.equal(s.left, 20);
  assert.equal(s.resume, 19);
});
await test("最終HOLDのリプレイで当選したら次のBETは無料", () => {
  const s = live();
  s.stLamps[0] = 2;
  s.hold = { left: 1, part: 0, total: 2, peak: 1, move: 1, story: "count" };
  round(s, "replay");
  assert(s.replay);
  assert.equal(s.mode, "rush");
  assert.equal(s.lastRole, "replay");
  assert.equal(s.verdict?.kind, "judge");
  const coins = s.coins;
  round(s, "miss");
  assert.equal(s.coins, coins);
  assert(!s.replay);
});
