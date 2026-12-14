import { malformed, snapshot } from "./support.ts";
import type { GameState, Flag } from "../src/engine/types.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { initial, start, stop, borrow, maxBet } from "../src/engine/game.ts";
import {
  extraNote,
  legendNote,
  currentLegend,
  startsDrive,
} from "../src/engine/legend.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
function round(s: GameState, role: Flag | "", r = 0.21) {
  borrow(s);
  assert(start(s, role, () => r));
  for (const n of s.spin!.nav || [1, 0, 2]) assert(stop(s, n));
}
await test("7G＋αの上乗せを第3停止で反映、払い出しと別々に集計。セーブも復元", () => {
  let s = initial();
  round(s, "legend");
  assert.equal(s.lastClip, "legend");
  assert(s.upper);
  assert.equal(s.hits, 1);
  assert.equal(s.at, 1);
  assert.equal(s.left, 7);
  assert.equal(s.legends, 1);
  round(s, "miss");
  assert.equal(s.left, 7);
  assert.equal(s.legend!.total, 0);
  for (const [flag, min, left] of [
    ["miss", 50, 6],
    ["replay", 100, 5],
    ["chance", 200, 5],
    ["cherry", 300, 5],
    ["melon", 300, 5],
    ["strong", 300, 5],
  ] as const) {
    start(s, flag, () => 0.03);
    const prev: number = s.legend!.total;
    stop(s, 2);
    stop(s, 1);
    s = readTransfer(writeTransfer(snapshot(s))).s;
    assert.equal(s.legend!.total, prev);
    stop(s, 0);
    assert.equal(s.left, left);
    assert.equal(s.legend!.total, prev + min);
  }
  assert.equal(s.legend!.total, 1250);
  for (let i = 0; i < 5; i++) round(s, "bell");
  assert.equal(s.mode, "bonus");
  assert.equal(s.left, 1500);
  round(s, "cherry");
  assert.equal(s.left, 1528);
  round(s, "strong", 0.71);
  assert.equal(s.left, 1827);
  while (s.mode === "bonus") round(s, "bell");
  assert.equal(s.mode, "rush");
  assert(s.upper);
  assert.equal(s.left, 50);
  assert(!currentLegend(s));
  assert.equal(s.legend, null);
  assert.equal(s.points, 0);
  assert.equal(s.totalOut - s.totalIn + 500, s.coins - s.loan);
});
await test("すべての獲得段階と専用ボーナス中の上乗せ分布", () => {
  assert.deepEqual(
    [0.01, 0.4, 0.66, 0.8, 0.888, 0.966, 0.996].map((r) =>
      legendNote("miss", r),
    ),
    [50, 100, 150, 200, 300, 500, 1000],
  );
  for (const role of ["melon", "cherry"] as const)
    assert.deepEqual(
      [0.01, 0.625, 0.875].map((r) => extraNote(role, r)),
      [30, 50, 100],
    );
  assert.equal(extraNote("strong", 0.4999), 100);
  assert.equal(extraNote("chance", 0), 0);
});
await test("押し順ミスでも特化ゾーンの再演抽選を失わない", () => {
  const s = initial();
  round(s, "legend");
  round(s, "miss");
  for (let i = 0; i < 7; i++) round(s, "bell");
  s.left = 15;
  start(s, "bell", () => 0);
  for (const n of [1, 0, 2]) stop(s, n);
  assert.equal(s.pay, 0);
  assert.equal(s.left, 7);
  assert.equal(s.legends, 2);
  assert.equal(s.hits, 2);
  assert.equal(s.at, 1);
  assert.equal(s.top, 1);
  assert.equal(s.legend!.total, 0);
  assert.equal(s.movies.legend, 2);
  assert.equal(s.bonusResult?.kind, "legend");
  const encore = reload(s);
  round(encore, "bell", 0);
  assert.equal(encore.bonusResult, null);
  assert.equal(encore.bonusNotice?.kind, "legend");
  assert.equal(encore.left, 7);
  assert.equal(encore.legend?.gains, 0);
  const t = reload(encore);
  const notice = t.bonusNotice;
  assert(start(t, "bell", () => 0));
  assert(startsDrive(t, notice));
  for (const reel of t.spin!.nav!) assert(stop(t, reel));
  assert.equal(t.legend?.gains, 1);
  assert.equal(t.left, 6);
  assert.equal(t.legends, 2);
  assert.equal(t.hits, 2);
  assert.equal(t.movies.legend, 2);
});
await test("通常時の中段チェリーの一部と上位CZ成功の一部から7Gに突入", () => {
  const s = initial();
  assert(start(s, "", () => 0));
  assert.equal(s.spin!.role, "middleCherry");
  assert.equal(s.spin!.event, "legend");
  for (const i of [1, 0, 2]) assert(stop(s, i));
  assert.equal(s.mode, "legend");
  assert.equal(s.movies.premium, undefined);
  const t: GameState = { ...initial(), left: 1, mode: "extra", passed: true };
  round(t, "", 0.42);
  assert.equal(t.mode, "rush");
  const u: GameState = { ...initial(), left: 1, mode: "extra", passed: true };
  const rolls = [0.8, 0.018];
  assert(start(u, "", () => rolls.shift() ?? 0.8));
  for (const n of [0, 1, 2]) stop(u, n);
  assert.equal(u.mode, "legend");
});

await test("特化ゾーンの保存値に欠落、矛盾や未定義の枚数があれば拒否する", () => {
  const s = initial();
  round(s, "legend");
  round(s, "miss");
  start(s, "strong", () => 0.3);
  const rejected = (fields: Record<string, unknown>) =>
    assert.throws(() => readTransfer(malformed({ s: { ...s, ...fields } })));
  rejected({ left: 8 });
  rejected({ legend: null });
  rejected({ upper: false });
  rejected({ spin: { ...s.spin, value: undefined } });
  rejected({ spin: { ...s.spin, value: 0 } });
  rejected({ spin: { ...s.spin, value: 100 } });
  rejected({ spin: { ...s.spin, repeat: true } });
  rejected({ spin: { ...s.spin, value: 126187 } });
  for (const n of [0, 1, 2]) stop(s, n);
  for (let i = 0; i < 7; i++) round(s, "bell");
  start(s, "chance", () => 0.4);
  rejected({ spin: { ...s.spin, value: 50 } });
  rejected({ spin: { ...s.spin, repeat: true } });
});
await test("両パートで記録を残して後日談を解禁し、読了とともに引き継ぐ", async () => {
  const { chapterIndex } = await import("../src/story.ts");
  const s = initial();
  round(s, "legend");
  assert.equal(chapterIndex(s), 7);
  const score = { score: 523450, plays: 1, max: 15, full: false };
  s.scores["legend-drum-0"] = score;
  s.scores["normal-guitar-1"] = score;
  assert.equal(chapterIndex(s), 7);
  s.scores["legend-guitar-1"] = { ...score, score: 0 };
  assert.equal(chapterIndex(s), 7);
  s.scores["legend-guitar-2"] = score;
  assert.equal(chapterIndex(s), 8);
  s.read = 8;
  const t = readTransfer(writeTransfer(snapshot(s))).s;
  assert.equal(chapterIndex(t), 8);
  assert.equal(t.read, 8);
});

function reload(s: GameState) {
  return readTransfer(writeTransfer(snapshot(s))).s;
}
await test("DUALの確定中は小役だけを精算し、復元やBETを挟んでも次のレバーから7灯を抽選する", () => {
  for (const flag of ["legend", "middleCherry"] as const) {
    let s = initial();
    round(s, flag, 0.01);
    const prize = s.verdict;
    assert.equal(prize?.kind, "legend");
    assert(start(s, "replay", () => assert.fail("確定Gの先行上乗せ")));
    assert.equal(s.spin!.value, undefined);
    assert(!startsDrive(s, null));
    for (const reel of [2, 1, 0]) {
      assert(stop(s, reel));
      s = reload(s);
      assert.deepEqual(s.bonusNotice, prize);
      assert.equal(s.left, 7);
      assert.equal(s.legend?.total, 0);
      assert.equal(s.legend?.gains, 0);
      assert.equal(s.judge, null);
    }
    const spent = s.totalIn;
    assert(s.replay);
    assert(!maxBet(s));
    const notice = s.bonusNotice;
    assert(!startsDrive(s, notice));
    let draws = 0;
    assert(
      start(s, "strong", () => {
        draws++;
        return 0.999;
      }),
    );
    assert.equal(draws, 1);
    assert(startsDrive(s, notice));
    assert.equal(s.bonusNotice, null);
    assert.equal(s.totalIn, spent);
    assert.equal(s.spin!.value, 1000);
    assert.equal(s.spin!.verdict, undefined);
    assert(stop(s, 1));
    s = reload(s);
    assert(!startsDrive(s, s.bonusNotice));
    assert(!start(s, "miss"));
    assert(stop(s, 2));
    assert.equal(s.legend?.total, 0);
    assert(stop(s, 0));
    assert.equal(s.left, 7);
    assert.equal(s.legend?.total, 1000);
    assert.equal(s.legend?.gains, 1);
    assert.equal(s.hits, 1);
    assert(maxBet(s));
    s = reload(s);
    const previous = s.bonusNotice;
    assert(start(s, "bell", () => 0));
    assert(!startsDrive(s, previous));
    for (const n of s.spin!.nav!) assert(stop(s, n));
    assert.equal(s.left, 6);
    assert.equal(s.legend?.total, 1050);
    assert.equal(s.totalIn, spent + 3);
  }
});

await test("旧版の確定画裏で既に引いた上乗せは消さず、二重にも加算しない", () => {
  let s = initial();
  round(s, "legend");
  assert(start(s, "bell", () => 0));
  const order = s.spin!.nav!;
  s.spin!.value = 500;
  assert(stop(s, order[0]));
  s = reload(s);
  assert.equal(s.spin!.value, 500);
  assert(stop(s, order[1]));
  assert(stop(s, order[2]));
  assert.equal(s.left, 6);
  assert.equal(s.bonusNotice?.kind, "legend");
  s = reload(s);
  assert.equal(s.legend?.total, 500);
  assert.equal(s.legend?.gains, 1);
  round(s, "bell", 0);
  assert.equal(s.legend?.total, 550);
  assert.equal(s.legend?.gains, 2);
  assert.equal(s.left, 5);
});

await test("残り1Gからの指定も確定画では消化せず、最初のレバーの実加算で払い出しへ", () => {
  const s = initial();
  round(s, "legend");
  s.left = 1;
  round(s, "bell", 0);
  assert.equal(s.mode, "legend");
  assert.equal(s.pay, 15);
  assert.equal(s.left, 1);
  const t = reload(s);
  const notice = t.bonusNotice;
  assert(start(t, "bell", () => 0));
  assert(startsDrive(t, notice));
  for (const n of t.spin!.nav!) assert(stop(t, n));
  assert.equal(t.mode, "bonus");
  assert.equal(t.left, 50);
  assert.equal(t.legend?.gains, 1);
});
