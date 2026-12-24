import assert from "node:assert/strict";
import test from "node:test";
import { initial, start, stop } from "../src/engine/game.ts";
import { prepareCZ } from "../src/engine/session-cz.ts";
import type { GameState, Flag } from "../src/engine/types.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { snapshot } from "./support.ts";

function round(s: GameState, flag: Flag, rng = () => 0.99) {
  const before = structuredClone(s.verdict);
  assert(start(s, flag, rng));
  assert.deepEqual(s.spin!.verdict ?? null, before);
  for (const reel of [2, 0]) {
    assert(stop(s, reel));
    assert.equal(s.verdict, null);
  }
  assert(stop(s, 1));
  return s.verdict;
}
const restore = (s: GameState) => readTransfer(writeTransfer(snapshot(s))).s;

await test("CZ突入・突破・失敗を別の判定で保存し、復元後に次のレバーで一度だけ引き継ぐ", () => {
  const s = initial();
  assert.equal(round(s, "cz")?.kind, "cz");
  assert(!round(s, "bell"));
  for (let i = 0; i < 3; i++) assert(!round(s, "strong"));
  assert.equal(round(s, "strong")?.kind, "opening");
  const saved = restore(s);
  for (let i = 0; i < 6; i++) assert(!round(saved, "strong"));
  assert.equal(saved.bonusType, "opening");
  const fail = initial();
  assert.equal(round(fail, "high")?.kind, "high");
  assert(!round(fail, "miss"));
  assert.equal(fail.left, 8);
  for (let i = 0; i < 8; i++) assert(!round(fail, "miss"));
  assert.deepEqual(round(fail, "miss"), { won: false, kind: "high" });
  assert.equal(fail.mode, "normal");
});

await test("上位CZの成功・V保証は上位ライブの告知だけを1回予約する", () => {
  const s = initial();
  prepareCZ(s, {
    kind: "extra",
    game: 8,
    result: "now",
  });
  assert.equal(round(s, "replay")?.kind, "upper");
  assert.equal(s.mode, "rush");
  assert(s.upper);
  assert.equal(s.left, 50);
  const late = restore(s);
  assert(!round(late, "miss"));
  assert.equal(late.left, 50);
  assert(!round(late, "miss"));
  assert.equal(late.left, 49);
  const ticket = initial();
  ticket.upperTicket = true;
  assert.equal(round(ticket, "extra")?.kind, "upper");
  assert(!round(ticket, "miss"));
  assert.equal(ticket.left, 50);
  assert(!round(ticket, "miss"));
  assert.equal(ticket.left, 49);
  assert.equal(ticket.top, 1);
});

await test("BONUS告知も次の有効レバーへ一度だけ引き継ぐ", () => {
  const s = initial();
  s.mode = "cz";
  s.left = 2;
  s.run = { part: 3, clear: false, locked: false, drive: false };
  const rolls = [0.01];
  assert.equal(round(s, "bell", () => rolls.shift() ?? 0.99)?.kind, "opening");
  assert.equal(s.bonusType, "opening");
  assert.equal(s.left, 100);
  assert(!round(s, "miss"));
  assert.equal(s.mode, "bonus");
});

await test("HOLD途中は未確定。復元後もボーナスの種類を引き継ぐ", () => {
  const s = initial();
  assert.equal(round(s, "at")?.kind, "opening");
  assert(round(s, "judge"));
  assert.equal(s.hits, 1);
  assert(!round(s, "bell"));
  const hold: GameState = {
    ...initial(),
    mode: "rush",
    phase: "main",
    left: 20,
  };
  assert(!round(hold, "cherry", () => 0.99999));
  assert.equal(hold.hold?.left, 4);
  for (let i = 0; i < 3; i++) assert(!round(hold, "miss"));
  assert(round(hold, "miss"));
  assert.equal(hold.hits, 1);
  const other = initial();
  assert.equal(round(other, "at")?.kind, "opening");
  assert.equal(round(other, "judge")?.kind, "judge");
  assert.equal(other.hits, 1);
  const next = initial();
  assert.equal(round(next, "cz")?.kind, "cz");
  assert(!round(next, "strong"));
  assert.equal(next.run, undefined);
  for (let i = 0; i < 3; i++) assert(!round(next, "strong"));
  assert.equal(round(next, "strong")?.kind, "opening");
  assert.equal(next.bonusType, "opening");
});

await test("CZ中と通常時の天井を越えたら次レバーでプロローグBONUSの結果を表示する", () => {
  const s: GameState = {
    ...initial(),
    mode: "cz",
    left: 2,
    since: 249,
    ceiling: 250,
  };
  assert.equal(round(s, "miss")?.kind, "opening");
  assert.equal(s.mode, "bonus");
  assert.equal(s.bonusType, "opening");
  assert.equal(s.at, 1);
  const normal = initial();
  normal.since = 846;
  for (let i = 0; i < 3; i++) assert(!round(normal, "miss"));
  assert.equal(normal.since, 849);
  assert.equal(round(normal, "miss")?.kind, "opening");
  assert.equal(normal.bonusType, "opening");
});

await test("天井到達ゲームを第2停止から復元してもプロローグBONUSの当選を引き継ぐ", () => {
  const old: GameState = {
    ...initial(),
    mode: "cz",
    left: 2,
    since: 249,
    ceiling: 250,
  };
  assert(start(old, "miss", () => 0.99));
  assert.equal(old.spin?.event, "pass");
  assert(stop(old, 0));
  assert(stop(old, 1));
  const s = restore(old);
  assert(stop(s, 2));
  assert.equal(s.bonusType, "opening");
  assert.equal(s.verdict?.kind, "opening");
});
