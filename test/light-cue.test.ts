import assert from "node:assert/strict";
import test from "node:test";
import { initial, start, stop } from "../src/engine/game.ts";
import { lightsOnAward } from "../src/engine/light-cue.ts";
import { prepareCZ } from "../src/engine/session-cz.ts";
import type { GameState, Flag } from "../src/engine/types.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { snapshot } from "./support.ts";

function round(s: GameState, flag: Flag, rng = () => 0.99) {
  assert(start(s, flag, rng));
  const spin = s.spin!;
  const before = structuredClone(s);
  for (const reel of [2, 0]) {
    assert(stop(s, reel));
    assert(!lightsOnAward(before, spin, s));
  }
  assert(stop(s, 1));
  const settled = structuredClone(s);
  const result = lightsOnAward(before, spin, s);
  assert.deepEqual(s, settled);
  return result;
}
const restore = (s: GameState) => readTransfer(writeTransfer(snapshot(s))).s;

await test("CZ突入と失敗で光らず、告知は成功ゲームの第3停止だけ。復元後も重ねない", () => {
  const s = initial();
  assert(!round(s, "cz"));
  assert(!round(s, "bell"));
  assert(round(s, "strong"));
  const saved = restore(s);
  for (let i = 0; i < 6; i++) assert(!round(saved, "strong"));
  assert.equal(saved.bonusType, "opening");
  const fail = initial();
  assert(!round(fail, "high"));
  for (let i = 0; i < 8; i++) assert(!round(fail, "miss"));
  assert(fail.retry);
  assert.equal(fail.mode, "normal");
});

await test("旧後告知も当選ゲームで移行。上位の復活、V保証もそれぞれ一度だけ点灯", () => {
  const s = initial();
  prepareCZ(s, {
    kind: "extra",
    game: 9,
    result: "late",
    lock: 1,
    actor: "N",
    color: "blue",
  });
  assert(round(s, "replay"));
  assert.equal(s.mode, "rush");
  assert(s.upper);
  assert.equal(s.left, 50);
  const late = restore(s);
  assert(!round(late, "miss"));
  assert.equal(late.left, 49);
  const revived = initial();
  revived.mode = "extra";
  revived.left = 1;
  const rolls = [0.9, 0.05];
  assert(round(revived, "miss", () => rolls.shift() ?? 0.8));
  assert.match(revived.message, /復活/);
  const ticket = initial();
  ticket.upperTicket = true;
  assert(round(ticket, "extra"));
  assert(!round(ticket, "miss"));
  assert.equal(ticket.left, 49);
  assert.equal(ticket.top, 1);
});

await test("一発告知でも当選したゲームだけ点灯する", () => {
  const s = initial();
  s.signal = "win";
  s.mode = "cz";
  s.left = 2;
  const rolls = [0.01];
  assert(round(s, "bell", () => rolls.shift() ?? 0.99));
  assert.equal(s.bonusType, "opening");
  assert.equal(s.left, 100);
  assert(!round(s, "miss"));
  assert.equal(s.mode, "bonus");
});

await test("AT中はHOLDの途中と不成立で光らず、ボーナス確定時だけ点灯。通常時やオフは無効", () => {
  const s = initial();
  assert(!round(s, "at"));
  assert(round(s, "bonus"));
  assert.equal(s.hits, 1);
  assert(!round(s, "bell"));
  const hold: GameState = {
    ...initial(),
    mode: "rush",
    phase: "main",
    left: 20,
  };
  assert(!round(hold, "cherry"));
  assert.equal(hold.hold?.left, 2);
  assert(!round(hold, "miss"));
  assert(round(hold, "miss"));
  assert.equal(hold.hits, 1);
  const other = initial();
  assert(!round(other, "bonus"));
  assert(!round(other, "at"));
  other.moviesMode = "off";
  assert(!round(other, "episode"));
  assert.equal(other.hits, 2);
  assert(!round(other, "cz"));
  assert(!round(other, "strong"));
  assert.equal(other.bonusType, "opening");
});

await test("CZ中の天井はそのGで初告知する。裏当選でも光り、告知済みなら重ねない", () => {
  for (const [passed, announced] of [
    [false, false],
    [true, false],
    [true, true],
  ] as const) {
    const s: GameState = {
      ...initial(),
      mode: "cz",
      left: 2,
      since: 249,
      ceiling: 250,
      passed,
      czAnnounced: announced,
    };
    assert.equal(round(s, "miss"), !announced);
    assert.equal(s.mode, "bonus");
    assert.equal(s.bonusType, "opening");
    assert.equal(s.at, 1);
  }
  const normal = initial();
  normal.since = 849;
  assert(!round(normal, "miss"));
  assert.equal(normal.bonusType, "opening");
});

await test("旧版の天井到達ゲームを第2停止から復元してもプロローグ開始で点灯", () => {
  const old: GameState = {
    ...initial(),
    mode: "cz",
    left: 2,
    since: 249,
    ceiling: 250,
  };
  assert(start(old, "miss", () => 0.99));
  old.spin!.event = "";
  delete old.spin!.session;
  delete old.spin!.lock;
  assert(stop(old, 0));
  assert(stop(old, 1));
  const s = restore(old);
  const before = structuredClone(s);
  const spin = s.spin!;
  assert(stop(s, 2));
  assert.equal(s.bonusType, "opening");
  assert(lightsOnAward(before, spin, s));
});
