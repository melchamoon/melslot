import assert from "node:assert/strict";
import test from "node:test";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import type { Flag, GameState, Hold, Random } from "../src/engine/types.ts";
import { enteringStory } from "../src/engine/hold-story.ts";
import { storyLength } from "../src/engine/story-lights.ts";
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
    const gifted: GameState = { ...s, phase: "main", skills: [1, 1, 1, 1] };
    for (const value of [0, win - 1e-6, win, oldLimit, 1 - Number.EPSILON]) {
      let calls = 0;
      const hold = rushDraw(s, role, () => (calls++ ? 0.98 : value))?.hold;
      assert.equal(calls, 1);
      assert(hold?.story && hold.total);
      assert.equal(hold.left, hold.total);
      assert.equal(!!hold.right, value < win);
      assert(!hold.guaranteed);
      assert.equal(hold.prize, "");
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

await test("当選区間と失敗区間を各1万等分。演目と延長前の長さが独立。延長は当選済みのみ", () => {
  for (const hit of [true, false]) {
    const s = encore();
    const ranks = hit ? [12, 33, 55] : [65, 30, 5];
    const lengths = hit ? [18, 25, 30, 27] : [50, 30, 15, 5];
    const counts = ranks.map(() => lengths.map(() => 0));
    for (let cell = 0; cell < 10000; cell++) {
      const step = (cell + 0.5) / 10000;
      const roll = hit ? 0.25 * step : 0.25 + 0.75 * step;
      const hold = rushDraw(s, "replay", () => roll)?.hold;
      assert(hold?.story && hold.total);
      assert.equal(!!hold.right, hit);
      assert.equal(hold.left, hold.total);
      const original = storyLength(hit, cell % 100);
      if (hit) assert(hold.total >= original);
      else assert.equal(hold.total, original);
      assert.equal(hold.total - 1, hold.peak);
      counts[["count", "answer", "unison"].indexOf(hold.story)][original - 2]++;
    }
    assert.deepEqual(
      counts,
      ranks.map((weight) => lengths.map((n) => weight * n)),
    );
  }
});

await test("すべてのVと確定役が必ず強へ。初回だけ3輪が中段に揃い、再読込でも二重に消化しない", () => {
  for (const role of [
    "cherry",
    "melon",
    "chance",
    "replay",
    "strong",
    "middleCherry",
  ] as const) {
    let s = encore();
    if (role === "melon") s.upper = true;
    if (role === "chance") s.skills[3] = 2;
    if (role === "replay") s.skills[0] = 2;
    assert(start(s, role, () => 0.99999));
    assert(stop(s, 2));
    s = reload(s);
    complete(s);
    const triggered = s.hold;
    assert(triggered?.guaranteed && triggered.right);
    assert.equal(enteringStory(s), "unison");
    assert.equal(s.verdict, null);
    const cost = s.replay ? 0 : 3;
    const coins = s.coins;
    if (!s.replay) assert(maxBet(s));
    s = reload(s);
    assert.equal(enteringStory(s), "unison");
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
    assert.equal(s.verdict?.story, "unison");
    assert.equal(s.verdict?.guaranteed, true);
    assert.equal(s.resume, 10);
    assert.equal(s.hits, 1);
    assert(start(s, "miss"));
    assert.equal(reload(s).spin?.verdict?.story, "unison");
  }
});

function five(prize: Hold["prize"] = "") {
  const s = encore();
  s.hold = { left: 5, total: 5, part: 0, prize, story: "count" };
  return s;
}
await test("5Gの弱い物語でも道中で昇格。再HOLD・残数延長・物語の変更はしない", () => {
  let s = five();
  play(s, "cherry");
  assert.equal(s.hold?.prize, "bonus");
  assert.equal(s.hold?.guaranteed, undefined);
  for (const [remaining, prize] of [
    [3, "double"],
    [2, "episode"],
    [1, "blue"],
  ] as const) {
    play(s, "strong");
    s = reload(s);
    assert.deepEqual(s.hold, {
      left: remaining,
      total: 5,
      story: "count",
      part: 0,
      prize,
    });
  }
  play(s, "miss");
  assert.equal(s.bonusType, "blue");
  assert.equal(s.verdict?.story, "count");
  assert(!s.verdict?.guaranteed);
});

await test("旧保存の中段チェリーからもWは200枚、青7・エピソードと上位権利は維持", () => {
  for (const prize of ["", "bonus", "double", "episode", "blue"] as const)
    for (const steps of [0, 2, 4]) {
      let s = five(prize);
      for (let i = 0; i < steps; i++) play(s, "miss");
      play(s, "middleCherry");
      s = reload(s);
      while (s.hold) play(s, "miss");
      assert.equal(s.mode, "bonus");
      if (s.bonusType === "double") assert.equal(s.left, 200);
      else assert(s.left >= 500);
      assert(s.upperTicket);
      assert.equal(s.points, 1000);
      assert.equal(s.resume, 10);
      assert.equal(
        s.bonusType,
        prize === "blue" || prize === "episode" ? prize : "double",
      );
      assert.equal(reload(s).left, s.left);
    }
  let s = encore();
  play(s, "middleCherry");
  assert(s.hold?.middle && s.hold.guaranteed);
  assert.equal(s.pay, 2);
  play(s, "strong");
  s = reload(s);
  while (s.hold) play(s, "miss");
  assert.equal(s.judge?.floor, "double");
  assert.equal(s.judge?.middle, true);
  assert.equal(s.judge?.boost, 1);
  assert.equal(s.judge?.kind, undefined);
  assert(s.upperTicket);
  assert.equal(s.points, 1000);
});

await test("強・5Gも失敗する。最後の落選と次レバーの演目を保存", () => {
  let s = five();
  s.hold!.story = "unison";
  for (let i = 0; i < 5; i++) {
    play(s, "miss");
    s = reload(s);
  }
  assert.deepEqual(s.verdict, { won: false, kind: "hold", story: "unison" });
  assert.equal(s.left, 8);
  assert(start(s, "miss"));
  assert.deepEqual(reload(s).spin?.verdict, {
    won: false,
    kind: "hold",
    story: "unison",
  });
});

await test("旧STの2Gと途中抽選を移行。矛盾する長さや物語の差替えを拒否", () => {
  const legacy = encore();
  legacy.hold = { left: 2, part: 0, prize: "" };
  assert(start(legacy, "cherry", () => 0.98));
  const s = reload(legacy);
  assert.equal(s.hold?.total, 2);
  assert(s.hold?.story);
  assert.equal(s.spin?.rush?.hold?.story, s.hold.story);
  assert.equal(s.spin?.rush?.hold?.prize, "bonus");
  for (const edit of [
    { left: 0 },
    { total: 6 },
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

await test("STの書換込み成功率は弱＜中＜強、2G＜3G＜4G＜5G＜6G。6Gだけ当選確定", () => {
  let seed = 0x4d454c43;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  }
  const ranks = ["count", "answer", "unison"];
  const groups = ranks.map(() =>
    Array.from({ length: 5 }, () => ({ n: 0, hit: 0 })),
  );
  for (let i = 0; i < 100000; i++) {
    const s = encore();
    s.track = i % 2 ? "drum" : "guitar";
    play(s, "", random);
    const hold = s.hold;
    if (!hold?.story || !hold.total || hold.guaranteed) continue;
    const before = s.games;
    while (s.hold) play(s, "", random);
    const group = groups[ranks.indexOf(hold.story)][s.games - before - 2];
    group.n++;
    group.hit += Number(!!s.verdict?.won);
    if (hold.right) assert(s.verdict?.won);
  }
  for (const row of groups) {
    for (const { n, hit } of row.slice(0, 4)) assert(hit > 0 && hit < n);
    assert(row[4].n && row[4].n === row[4].hit);
  }
  const byLength = groups[0].map((_, i) => groups.map((row) => row[i]));
  for (const table of [groups, byLength]) {
    let previous = 0;
    for (const row of table) {
      const hits = row.reduce((sum, group) => sum + group.hit, 0);
      const rate = hits / row.reduce((sum, group) => sum + group.n, 0);
      assert(rate > previous);
      assert.equal(rate === 1, row === byLength[4]);
      previous = rate;
    }
  }
});
