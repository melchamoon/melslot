import { enterBonus, finishDriveJudge, flyDrive, snapshot } from "./support.ts";
import type { GameState, Flag } from "../src/engine/types.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { decideJudge, openJudge } from "../src/engine/live-judge.ts";
import { start, stop, initial, borrow } from "../src/engine/game.ts";
import { liveNet, readyForFinale } from "../src/engine/results.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";

function run(s: GameState, flag: Flag | "", r = 0.997) {
  borrow(s);
  assert(start(s, flag, () => r));
  for (const i of s.spin!.nav || [0, 1, 2]) stop(s, i);
}
// A long W from LIVE JUDGE. The game of its card costs 3 medals of the live,
// so 200 bells end 15 medals short of the remaining balance.
function longBonus(s: GameState, left = 3015) {
  enterBonus(s, "double");
  s.left = left;
}
function restore(s: GameState) {
  return readTransfer(writeTransfer(snapshot(s))).s;
}
await test("差枚2400枚到達時は全額を消化してから再スタート、次の完走は新しい起点で計算", () => {
  let s = initial();
  s.coins = 3;
  longBonus(s);
  for (let i = 0; i < 200; i++) run(s, "bell");
  assert.equal(s.loan, 500);
  assert.equal(liveNet(s), 2397);
  assert(!readyForFinale(s));
  assert.equal(s.left, 15);
  start(s, "bell", () => 0.52);
  const [a, b, c] = s.spin!.nav!;
  stop(s, a);
  stop(s, b);
  s = restore(s);
  assert.equal(s.spin!.afterFinale, false);
  stop(s, c);
  assert.equal(liveNet(s), 2409);
  assert.equal(s.live!.anchor, 2409);
  assert.equal(s.mode, "finale");
  assert.equal(s.left, 10);
  assert(!s.upper);
  assert.equal(s.hits, 1);
  assert.equal(s.at, 1);
  assert.equal(s.top, 0);
  assert.equal(s.points, 0);
  assert.equal(s.lastClip, "finale");
  assert.equal(s.finales, 1);
  assert(!readyForFinale(s));
  const games = s.games;
  assert(start(s, "redBell", () => 0.52));
  const order = s.spin!.nav!;
  assert.equal(order.length, 3);
  assert.equal(s.spin!.rush, null);
  assert.equal(s.spin!.points, null);
  stop(s, order[0]);
  s = restore(s);
  assert.deepEqual(s.spin!.nav, order);
  stop(s, order[1]);
  stop(s, order[2]);
  assert.equal(s.pay, 15);
  assert.equal(s.left, 9);
  for (let i = 9; i > 0; i--) {
    run(s, "middleCherry");
    assert.equal(s.cherryStock, 10 - i);
    assert.equal(s.parody, undefined);
    assert.equal(s.left, i - 1);
    assert.equal(s.points, 0);
    assert.equal(s.hits, 1);
    assert.equal(s.judge, null);
    assert.equal(s.mode, "finale");
    s = restore(s);
  }
  assert.equal(s.games, games + 10);
  assert.equal(s.mode, "finale");
  assert.equal(s.left, 0);
  assert.equal(s.top, 0);
  s = restore(s);
  assert(start(s, "miss"));
  assert.equal(s.cherryStock, 8);
  assert.equal(s.parody?.id, "shinken");
  assert.equal(s.mode, "rush");
  assert.equal(s.left, 50);
  assert(s.upper);
  for (const i of [0, 1, 2]) stop(s, i);
  // An upper RUSH floors the seven at W.
  enterBonus(s, "double");
  for (let i = 0; i < 14; i++) run(s, "bell");
  assert.equal(s.lastClip, "encore");
  assert.equal(s.finales, 1);
  assert.equal(s.top, 1);
  longBonus(s, 3000);
  while (!readyForFinale(s)) run(s, "bell");
  assert.equal(s.mode, "bonus");
  assert(s.left > 0);
  assert.equal(s.finales, 1);
  while (s.mode === "bonus") run(s, "bell");
  assert.equal(s.finales, 2);
  assert.equal(s.top, 1);
  assert.equal(s.live!.anchor, liveNet(s));
  assert.equal(s.coins - s.loan, 3 + s.totalOut - s.totalIn);
});
await test("押し順を外してもフィナーレとその後の抽選を維持し、差枚は実払いで集計", () => {
  const s = initial();
  longBonus(s);
  for (let i = 0; i < 200; i++) run(s, "bell");
  start(s, "bell", () => 0.003);
  assert(s.spin!.afterFinale);
  for (const i of [0, 1, 2]) stop(s, i);
  assert.equal(liveNet(s), 2395);
  assert.equal(s.live!.anchor, 2409);
  assert.equal(s.pay, 1);
  assert.equal(s.mode, "finale");
  assert(s.finaleDrive);
  assert.equal(s.lastClip, "finale");
  assert.equal(s.finales, 1);
});
await test("フィナーレの特化ゾーン抽選をレバーで決定し、再読込でも維持", () => {
  let s = initial();
  longBonus(s);
  for (let i = 0; i < 200; i++) run(s, "bell");
  start(s, "bell", () => 0.025);
  assert(s.spin!.afterFinale);
  s = restore(s);
  for (const i of s.spin!.nav!) stop(s, i);
  assert.equal(s.mode, "finale");
  assert.equal(s.hits, 1);
  assert.equal(s.legends, 0);
  assert.equal(s.lastClip, "finale");
  s = restore(s);
  for (let i = 0; i < 10; i++) run(s, "middleCherry");
  assert.equal(s.mode, "finale");
  assert.equal(s.legends, 0);
  assert.equal(s.judge, null);
  s = restore(s);
  assert(start(s, "bell", () => 0.2));
  assert.equal(s.mode, "legend");
  assert.equal(s.hits, 2);
  assert.equal(s.at, 1);
  assert.equal(s.left, 10);
  assert.equal(s.legends, 1);
  assert.equal(s.meters[s.setting].legend, 1);
  assert.equal(s.finales, 1);
  assert.deepEqual(restore(s).meters, s.meters);
  s = restore(s);
  for (const i of [0, 1, 2]) stop(s, i);
  assert.deepEqual(s.bonusNotice, {
    won: true,
    kind: "legend",
    clip: "finale",
  });
  assert.equal(s.left, 10);
  assert.equal(s.legend?.total, 0);
  s = restore(s);
  assert(openJudge(s));
  assert.equal(s.bonusNotice, null);
  assert.equal(s.judge?.step, "ready");
  assert(decideJudge(s));
  run(s, "bell", 0.02);
  assert.equal(s.judge, null);
  assert.equal(s.left, 9);
  assert.equal(s.legend?.gains, 1);
  assert.equal(s.finales, 1);
  assert.equal(s.bonusProgress?.clip, "finale");
});
await test("特化ボーナスは上乗せ区間と全支払いを済ませてから完走扱い", () => {
  const s = initial();
  run(s, "legend");
  run(s, "miss");
  finishDriveJudge(s);
  flyDrive(s);
  s.left = s.legend!.total = 7000;
  for (let i = 0; i < 300; i++) run(s, "bell");
  assert.equal(s.finales, 0);
  run(s, "strong");
  assert.equal(s.left, 2800);
  while (s.mode === "bonus") run(s, "bell");
  assert.equal(s.lastClip, "finale");
  assert.equal(restore(s).live!.anchor, liveNet(s));
  for (let i = 0; i < 10; i++) run(s, "miss");
  assert(start(s, "miss"));
  assert.equal(s.left, 50);
  assert.equal(s.top, 1);
  assert.equal(s.mode, "rush");
  assert.equal(s.legend, null);
});
await test("試聴用の強制フラグも中断可能で、その時点の差枚から集計を始める", () => {
  let s = initial();
  start(s, "finale");
  stop(s, 2);
  s = restore(s);
  stop(s, 1);
  stop(s, 0);
  assert.equal(s.mode, "finale");
  s = restore(s);
  assert.equal(s.left, 10);
  for (let i = 0; i < 10; i++) run(s, "", 0.2);
  assert.equal(s.mode, "finale");
  assert(start(s));
  assert.equal(s.mode, "rush");
  assert.equal(s.at, 1);
  assert.equal(s.top, 1);
  assert.equal(s.live!.anchor, 0);
  assert.equal(s.hits, 0);
  assert.equal(s.finales, 1);
  assert.equal(s.forced, 1);
});
