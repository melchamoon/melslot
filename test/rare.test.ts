import { decideJudge } from "../src/engine/live-judge.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Flag, GameState } from "../src/engine/types.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { snapshot } from "./support.ts";

import { winningRows, symbolAt } from "../src/engine/reels.ts";
function play(s: GameState, flag: Flag | "", r = 0.99) {
  assert(start(s, flag, () => r));
  const spin = s.spin!;
  for (const i of spin.nav || [0, 1, 2]) assert(stop(s, i));
  return spin;
}
await test("弱・強セッション目の自動停止の見本は中段・上段の3つだけが光る", () => {
  for (const [role, row] of [
    ["chance", 0],
    ["strong", -1],
  ] as const) {
    const s = initial();
    play(s, role);
    assert.deepEqual(
      s.positions.map((p, i) => symbolAt(i, p, row)),
      [6, 6, 7],
    );
    for (let i = 0; i < 3; i++)
      assert.deepEqual(winningRows(role, false, i), [row]);
    for (const offset of [-1, 0, 1])
      assert.notEqual(symbolAt(0, s.positions[0], offset), 2);
    assert.equal(s.pay, 1);
  }
});
await test("中段チェリーは1/16384で成立し、左中段に停止。初当たりと記録を復元", () => {
  const s = initial();
  let first = true;
  assert(
    start(s, "", () => {
      if (!first) return 0.7;
      first = false;
      return 1 / 16384 - 1e-10;
    }),
  );
  assert(stop(s, 0, 165));
  const t = readTransfer(writeTransfer(snapshot(s))).s;
  assert.equal(t.spin?.role, "middleCherry");
  assert.equal(t.centers[0], 2);
  assert(stop(t, 2));
  assert(stop(t, 1));
  assert.equal(t.mode, "normal");
  assert.deepEqual(t.pledge, { left: 3, award: "judge" });
  assert.equal(t.pay, 15);
  assert.equal(
    readTransfer(writeTransfer(snapshot(t))).s.meters[1].middleCherry,
    1,
  );
  for (let i = 0; i < 3; i++) play(t, "miss");
  assert.equal(t.mode, "rush");
  assert.equal(t.at, 1);
  assert.equal(t.judge?.step, "win");
  assert.equal(play(initial(), "", 1 / 16384).role, "strong");
});
await test("中段チェリーの特典はAT中にダブル以上と上位CZ成功、上位CZ中にDUAL DRIVE", () => {
  const s = initial();
  play(s, "at");
  for (let i = 0; i < 8; i++) play(s, "bell");
  play(s, "middleCherry");
  assert.equal(s.lastRole, "middleCherry");
  assert.equal(s.hold?.guaranteed, true);
  assert.equal(s.hold?.right?.floor, "double");
  assert.equal(s.points, 1000);
  assert(s.upperTicket);
  assert(s.hold?.total);
  for (let i = s.hold.total; i > 0; i--) play(s, "miss");
  assert.equal(s.judge?.floor, "double");
  play(s, "miss");
  play(s, "miss");
  assert(decideJudge(s, () => 0.99));
  assert.equal(s.bonusType, "double");
  assert.equal(s.resume, 50);
  assert.equal(s.left, 200);
  s.resume = 1;
  while (s.mode === "bonus") play(s, "bell");
  play(s, "miss");
  assert.equal(s.extra, 1);
  assert.equal(s.top, 1);
  assert.equal(s.left, 50);
  assert.deepEqual(s.verdict, { won: true, kind: "upper", clip: "live" });
  const t = readTransfer(writeTransfer(snapshot(s))).s;
  assert.equal(t.mode, "rush");
  assert.equal(t.upper, true);
  play(t, "miss");
  play(t, "extra");
  play(t, "miss");
  play(t, "middleCherry");
  assert.equal(t.lastRole, "middleCherry");
  assert(t.run?.drive);
  for (let i = 0; i < 3; i++) play(t, "miss");
  assert.equal(t.mode, "legend");
  assert.equal(t.verdict?.kind, "legend");
  assert.equal(t.lastRole, "miss");
  play(t, "replay");
  assert.equal(t.bonusNotice?.kind, "legend");
  assert.equal(t.legend?.total, 0);
  assert.equal(play(t, "replay").value, undefined);
  assert.equal(t.judge?.step, "ready");
  assert.equal(t.left, 10);
  assert(decideJudge(t));
  play(t, "middleCherry");
  assert.equal(t.legend?.climb?.stage, 2);
  assert.equal(t.verdict, null);
  assert.equal(t.left, 9);
});
await test("通常時のロングフリーズ抽選も中段チェリーの停止形を維持", () => {
  const s = initial();
  play(s, "middleCherry", 0.02);
  assert.equal(s.centers[0], 2);
  assert.equal(s.pay, 15);
  assert.equal(s.at, 0);
  for (let i = 0; i < 3; i++) play(s, "miss");
  assert.equal(s.mode, "legend");
  assert.equal(s.at, 1);
});
