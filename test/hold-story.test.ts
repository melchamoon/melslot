import assert from "node:assert/strict";
import test from "node:test";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import type { Flag, GameState, Random } from "../src/engine/types.ts";
import { enteringStory } from "../src/engine/hold-story.ts";

import { rushDraw } from "../src/engine/rush.ts";
import { revealPositions } from "../src/engine/reels.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { snapshot } from "./support.ts";

function encore(): GameState {
  return { ...initial(), mode: "rush", phase: "st", left: 9, track: "drum" };
}
function reload(s: GameState) {
  return readTransfer(writeTransfer(snapshot(s))).s;
}
function complete(s: GameState) {
  for (const i of [1, 0, 2])
    if (s.spin && !s.spin.stopped.includes(i)) assert(stop(s, i));
}
function play(s: GameState, flag: Flag | "", rng: Random = () => 0.98) {
  assert(start(s, flag, rng));
  complete(s);
}

await test("アンコールは非Vのリプレイ・レア役も必ず発展。ギフトLv.1と当選境界が等しい", () => {
  for (const [role, win, oldLimit] of [
    ["replay", 0.25, 0.5],
    ["cherry", 0.5, 0.8],
    ["melon", 0.5, 0.8],
    ["chance", 0.3, 0.8],
  ] as const) {
    const s = encore();
    if (role === "cherry") s.track = "guitar";
    const gifted: GameState = { ...s, phase: "intro", stLamps: [1, 1, 1, 1] };
    for (const value of [0, win - 1e-6, win, oldLimit, 1 - Number.EPSILON]) {
      let calls = 0;
      const hold = rushDraw(s, role, () => (calls++ ? 0.98 : value))?.hold;
      assert.equal(calls, 1);
      assert(hold?.story && hold.total);
      assert.equal(hold.left, hold.total);
      assert.equal(!!hold.right, value < win);
      assert(!hold.guaranteed);
      assert.equal(
        hold.part,
        ["replay", "cherry", "melon", "chance"].indexOf(role),
      );
      assert.deepEqual(hold, rushDraw(gifted, role, () => value)?.hold);
    }
  }
  for (const role of ["bell", "miss"] as const)
    assert.equal(
      rushDraw(encore(), role, () => 0),
      null,
    );
});

await test("すべてのVと確定役で当選を維持。初回だけ3輪が中段に揃い、再読込でも二重に消化しない", () => {
  for (const role of [
    "cherry",
    "melon",
    "chance",
    "replay",
    "strong",
  ] as const) {
    let s = encore();
    if (role === "melon") s.upper = true;
    if (role === "chance") s.stLamps[3] = 2;
    if (role === "replay") s.stLamps[0] = 2;
    assert(start(s, role, () => 0.99999));
    assert(stop(s, 2));
    s = reload(s);
    complete(s);
    const triggered = s.hold;
    assert(triggered?.guaranteed && triggered.right);
    assert.equal(enteringStory(s), triggered.story);
    assert.equal(s.verdict, null);
    const cost = s.replay ? 0 : 3;
    const coins = s.coins;
    if (!s.replay) assert(maxBet(s));
    s = reload(s);
    assert.equal(enteringStory(s), triggered.story);
    const total = triggered.left;
    for (let turn = total; turn > 0; turn--) {
      assert.equal(s.hold?.total, total);
      assert.equal(s.hold?.left, turn);
      const before = s.positions.slice();
      assert(start(s, "miss", () => 0.98));
      assert.equal(enteringStory(s), undefined);
      s = reload(s);
      assert.equal(s.coins, coins - cost - (total - turn) * 3);
      assert.deepEqual(
        s.positions,
        turn === total ? revealPositions() : before,
      );
      assert.equal(s.hold?.guaranteed, true);
      assert.equal(s.left, 9);
      complete(s);
      s = reload(s);
      assert.equal(enteringStory(s), undefined);
    }
    assert.equal(s.verdict?.story, triggered.story);
    assert.equal(s.verdict?.guaranteed, true);
    assert.equal(s.resume, 10);
    assert.equal(s.hits, 1);
    assert(start(s, "miss"));
    assert.equal(reload(s).spin?.verdict?.story, triggered.story);
  }
});

function four() {
  const s = encore();
  s.hold = { left: 4, total: 4, part: 0, peak: 4, move: 7, story: "count" };
  return s;
}
await test("4Gのチャレンジでも道中で当選・昇格。再HOLD・残数延長・物語の変更はしない", () => {
  let s = four();
  play(s, "cherry");
  assert.deepEqual(s.hold?.right, { floor: "bonus" });
  assert.equal(s.hold?.guaranteed, undefined);
  for (const [remaining, right] of [
    [2, { floor: "double" }],
    [1, { floor: "double", boost: 1 }],
  ] as const) {
    play(s, "strong");
    s = reload(s);
    assert.deepEqual(s.hold, {
      left: remaining,
      total: 4,
      peak: 4,
      move: 7,
      story: "count",
      part: 0,
      right,
    });
  }
  play(s, "strong");
  assert.equal(s.hold, null);
  assert.equal(s.judge?.floor, "double");
  assert.equal(s.judge?.boost, 2);
  assert.equal(s.judge?.kind, undefined);
  assert.equal(s.verdict?.story, "count");
  assert(!s.verdict?.guaranteed);
});

await test("物語途中の中段チェリーはW以上の権利と上位権利を維持してLIVE JUDGEへ", () => {
  for (const steps of [0, 2, 3]) {
    let s = four();
    for (let i = 0; i < steps; i++) play(s, "miss");
    play(s, "middleCherry");
    s = reload(s);
    while (s.hold) play(s, "miss");
    assert.equal(s.judge?.floor, "double");
    assert.equal(s.judge?.middle, true);
    assert.equal(s.judge?.kind, undefined);
    assert(s.upperTicket);
    assert.equal(s.points, 1000);
    assert.deepEqual(reload(s).judge, s.judge);
  }
  let s = encore();
  play(s, "middleCherry");
  assert(s.hold?.middle && s.hold.guaranteed);
  assert.equal(s.pay, 15);
  play(s, "strong");
  s = reload(s);
  while (s.hold) play(s, "miss");
  assert.equal(s.judge?.floor, "double");
  assert.equal(s.judge?.middle, true);
  assert.equal(s.judge?.boost, 1);
  assert.equal(s.judge?.kind, undefined);
  assert(s.upperTicket);
  assert.equal(s.points, 1000);
  assert.equal(s.verdict?.story, undefined);
  // A previous save could still name the hidden ST challenge at the last stop.
  Object.assign(s.verdict!, { story: "count", move: 1, rim: 1 });
  s = reload(s);
  assert.equal(s.verdict?.story, undefined);
  play(s, "miss");
  assert.equal(s.bonusNotice?.kind, "judge");
  assert.equal(s.bonusNotice?.story, undefined);
});

await test("STの2Gと途中抽選を復元。矛盾する長さや物語の差替えを拒否", () => {
  const saved = encore();
  saved.hold = { left: 2, total: 2, part: 0, peak: 1, move: 1, story: "count" };
  assert(start(saved, "cherry", () => 0.98));
  const s = reload(saved);
  assert.equal(s.hold?.total, 2);
  assert(s.hold?.story);
  assert.equal(s.spin?.rush?.hold?.story, s.hold.story);
  for (const edit of [
    { left: 0 },
    { total: 6 },
    { peak: 2 },
    { peak: undefined },
    { move: undefined },
    { left: 3 },
    { story: "missing" },
    { guaranteed: true },
    { middle: true },
  ]) {
    const bad = structuredClone(s);
    Object.assign(bad.hold!, edit);
    assert.throws(() => reload(bad));
  }
  s.spin.rush.hold.left = 2;
  assert.throws(() => reload(s));
});

await test("ST発展直前の回転は1G目から。中段チェリーの権利は進行中も引き継ぐ", () => {
  const s = encore();
  assert(start(s, "middleCherry"));
  const before = reload(s);
  assert(before.spin?.rush?.hold);
  before.spin.rush.hold.left = 1;
  assert.throws(() => reload(before));
  complete(s);
  assert(start(s, "miss"));
  const during = reload(s);
  assert(during.spin?.rush?.hold);
  delete during.spin.rush.hold.middle;
  assert.throws(() => reload(during));
});
