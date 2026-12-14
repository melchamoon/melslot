import { decideJudge } from "../src/engine/live-judge.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import { enteringStory } from "../src/engine/hold-story.ts";
import { revealPositions } from "../src/engine/reels.ts";
import { victoryCue } from "../src/engine/signal.ts";
import { rushDraw } from "../src/engine/rush.ts";
import type { GameState, Flag, Hold } from "../src/engine/types.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { snapshot } from "./support.ts";

const sections = [
  ["intro", 20, false, 50],
  ["main", 50, false, 49],
  ["main", 50, true, 49],
  ["st", 10, false, 10],
  ["st", 10, true, 10],
] as const;

function live(
  phase: GameState["phase"],
  left: number,
  upper = false,
): GameState {
  return { ...initial(), mode: "rush", phase, left, upper };
}
const reload = (s: GameState) => readTransfer(writeTransfer(snapshot(s))).s;
function finish(s: GameState) {
  assert(s.spin);
  for (const i of s.spin.nav ?? [1, 2, 0])
    if (s.spin && !s.spin.stopped.includes(i)) assert(stop(s, i));
}
function play(s: GameState, role: Flag) {
  assert(start(s, role, () => 0.99));
  finish(s);
}

await test("全STで点灯した対応役は必ず発展し、Lv.0と各ボーナス当選境界を維持。追加抽選なし", () => {
  for (const [phase, left, upper] of sections)
    for (const track of ["drum", "guitar"] as const)
      for (const [role, part, entry, low, high] of [
        ["replay", 0, 0.4, 0.1, 0.25],
        ["cherry", 1, 1, 0.4, 0.5],
        ["melon", 2, 1, 0.4, 0.5],
        ["chance", 3, 0.7, 0.2, 0.3],
        ["strong", 3, 1, 1, 1],
      ] as const) {
        const s = live(phase, left, upper);
        s.track = track;
        const instrument =
          (role === "cherry" && (upper || track === "drum")) ||
          (role === "melon" && (upper || track === "guitar"));
        for (const skill of [0, 1, 2]) {
          s.skills[part] = skill;
          const lv = instrument ? 2 : Math.max(skill, phase === "st" ? 1 : 0);
          const win = [low, high, 1][lv];
          const gate = lv ? 1 : entry;
          for (const roll of [
            0,
            win - 1e-6,
            win,
            gate - 1e-6,
            gate,
            1 - Number.EPSILON,
          ].filter((v) => v < 1)) {
            let calls = 0;
            const hold = rushDraw(s, role, () => (calls++ ? 0.99 : roll))?.hold;
            assert.equal(calls, 1);
            assert.equal(!!hold, roll < gate);
            if (!hold) continue;
            assert.equal(!!hold.right, roll < win);
            assert.equal(!!hold.guaranteed, win === 1);
            if (win === 1) assert.equal(hold.story, "unison");
            assert(hold.total && hold.story);
            assert.equal(hold.left, hold.total);
          }
        }
      }
});

await test("アンコールの自然抽選は全対象で最終Gからも発展し、金Vだけが第3停止で告知される", () => {
  for (const track of ["drum", "guitar"] as const)
    for (const upper of [false, true])
      for (const [role, draw] of [
        ["replay", 0.1],
        ["chance", 0.035],
        ["cherry", 0.008],
        ["melon", 0.016],
        ["strong", 0.001],
        ["middleCherry", 0.00001],
        ["bell", 0.21],
        ["miss", 0.98],
      ] as const) {
        const s = live("st", 1, upper);
        s.track = track;
        const queue = [draw, 1 - Number.EPSILON];
        assert(start(s, "", () => queue.shift() ?? 0.98));
        const spin = s.spin;
        assert(spin && !spin.forced);
        assert.equal(spin.role, role);
        for (const i of [2, 0]) {
          assert(stop(s, i, 0));
          assert.equal(s.hold, null);
          assert.equal(victoryCue(s, spin), "");
        }
        assert(stop(s, 1, 0));
        if (role === "bell" || role === "miss") {
          assert.equal(s.mode, "normal");
          assert.equal(s.hold, null);
          continue;
        }
        const v =
          role === "strong" ||
          role === "middleCherry" ||
          (role === "cherry" && (upper || track === "drum")) ||
          (role === "melon" && (upper || track === "guitar"));
        const first = reload(s);
        const hold = first.hold;
        assert(hold?.story);
        assert.equal(first.left, 1);
        assert.equal(!!hold.guaranteed, v);
        assert.equal(!!hold.right, v);
        assert.equal(victoryCue(s, spin), v ? "rise" : "");
        assert.equal(enteringStory(first), hold.story);
        // Another lit role inside the story can upgrade its award, never nest one.
        const next = [0.1, 0.99];
        assert(start(first, "", () => next.shift() ?? 0.99));
        assert.equal(first.spin?.role, "replay");
        finish(first);
        assert.equal(first.hold?.story, hold.story);
        assert.equal(first.hold?.left, hold.left - 1);
        assert.equal(first.left, 1);
        assert.equal(enteringStory(first), undefined);
      }
});

const stories = [
  ["count", 5, 45],
  ["answer", 22, 75],
  ["unison", 59, 98],
] as const;
const lengths = [
  [2, 10, 25],
  [3, 30, 65],
  [4, 53, 83],
  [5, 90, 97],
] as const;
await test("全区間で3演目×2〜5Gの当落を保つ。セッション柄は入口だけ、残りは1Gだけ消化、結果は1G保持", () => {
  for (const [phase, left, upper, resume] of sections)
    for (const won of [true, false])
      for (const [story, hitRank, missRank] of stories)
        for (const [total, hitLength, missLength] of lengths) {
          let s = live(phase, left, upper);
          const [chance, entry] = phase === "st" ? [0.25, 1] : [0.1, 0.4];
          const cell = won
            ? hitRank * 100 + hitLength
            : missRank * 100 + missLength;
          // Use the non-extended end of each colour interval.
          const residual = (cell + 0.0001) / 1e4;
          const roll = won
            ? residual * chance
            : chance + residual * (entry - chance);
          const queue = [roll, 0.99];
          assert(start(s, "replay", () => queue.shift() ?? 0.99));
          finish(s);
          s = reload(s);
          assert.equal(s.hold?.total, total);
          assert.equal(enteringStory(s), story);
          assert.equal(s.hold?.guaranteed, undefined);
          assert.equal(s.verdict, null);
          for (let turn = total; turn >= 1; turn--) {
            assert.equal(s.left, left);
            assert.equal(s.hold?.left, turn);
            assert.equal(s.hold?.story, story);
            assert.equal(s.hold?.total, total);
            const old = s.positions;
            assert(start(s, "miss", () => 0.99));
            assert.deepEqual(
              s.positions,
              turn === total ? revealPositions() : old,
            );
            assert(stop(s, 2));
            s = reload(s);
            assert.equal(enteringStory(s), undefined);
            finish(s);
          }
          assert.equal(s.totalIn, total * 3);
          assert.equal(s.games, 1 + total);
          assert.equal(s.hold, null);
          assert.equal(s.hits, Number(won));
          assert.equal(s.verdict?.story, story);
          assert.equal(s.verdict?.won, won);
          assert.equal(s.mode, "rush");
          assert.equal(s.judge?.step, won ? "win" : undefined);
          if (won) assert.equal(s.resume, resume);
          else assert.equal(s.left, left - 1);
          const verdict = s.verdict;
          play(s, "bell");
          assert(maxBet(s));
          s = reload(s);
          assert.deepEqual(won ? s.bonusNotice : s.resultNotice, verdict);
          assert(start(s, "miss", () => 0.99));
          assert.equal(s.bonusNotice, null);
          assert.equal(s.resultNotice, null);
        }
});

await test("各STで中段チェリーからW以上。青優遇後も本抽選前に種類が決まらない", () => {
  for (const [phase, left, upper, resume] of sections)
    for (const promotions of [0, 1, 2]) {
      let s = live(phase, left, upper);
      play(s, "middleCherry");
      assert.equal(s.hold?.story, "unison");
      assert.equal(s.hold?.guaranteed, true);
      assert.equal(s.hold?.middle, true);
      assert.equal(s.points, 1000);
      assert.equal(s.upperTicket, !upper);
      assert(s.hold?.total);
      const total = s.hold.total;
      for (let i = 0; i < total; i++) {
        s = reload(s);
        play(s, i < promotions ? "strong" : "miss");
      }
      assert.equal(s.bonusType, "");
      assert.equal(s.judge?.floor, "double");
      assert.equal(s.judge?.boost, promotions || undefined);
      assert.equal(s.hits, 1);
      assert.equal(s.resume, resume);
      assert.equal(s.upperTicket, !upper);
      assert.equal(s.verdict?.guaranteed, true);
      play(s, "miss");
      play(s, "miss");
      const blue = reload(s);
      assert(decideJudge(blue, () => 0.01));
      assert.equal(blue.bonusType, "blue");
      assert(decideJudge(s, () => 0.99));
      assert.equal(s.bonusType, "double");
      assert.equal(s.left, 200);
    }
});

function legacy(hold: Hold): Hold {
  return {
    left: hold.left === hold.total ? 2 : hold.left,
    part: hold.part,
    prize: hold.right?.floor ?? hold.prize,
  };
}
function balances(s: GameState) {
  return [s.coins, s.loan, s.totalIn, s.totalOut, s.games, s.hits, s.left];
}
await test("旧20/50Gの発展回転・2G待ち・途中の保存で抽選・出目・残高を引き継ぐ", () => {
  for (const [phase, left] of [
    ["intro", 20],
    ["main", 50],
  ] as const) {
    let s = live(phase, left);
    assert(start(s, "strong", () => 0.99));
    assert(s.spin?.rush?.hold);
    s.spin.rush.hold = legacy(s.spin.rush.hold);
    assert(stop(s, 2));
    const restored = reload(s);
    assert.deepEqual(balances(restored), balances(s));
    assert.deepEqual(restored.positions, s.positions);
    assert.deepEqual(restored.spin?.stopped, [2]);
    assert.equal(restored.spin?.rush?.hold?.prize, "bonus");
    finish(restored);
    assert.equal(enteringStory(restored), "unison");
    assert.equal(restored.hold?.guaranteed, true);
    assert.equal(restored.hold?.total, 6);
    assert.equal(restored.hold.left, 6);
    s = live(phase, left);
    s.hold = { left: 2, part: 0, prize: "" };
    assert(start(s, "cherry", () => 0.99));
    assert(stop(s, 1));
    const first = reload(s);
    assert.equal(first.hold?.total, 2);
    assert.equal(first.hold?.prize, "");
    assert.equal(first.spin?.rush?.hold?.story, first.hold?.story);
    assert.equal(first.spin?.rush?.hold?.prize, "bonus");
    assert.equal(enteringStory(first), undefined);
    assert.deepEqual(balances(first), balances(s));
    finish(first);
    assert(first.hold);
    assert.equal(first.hold.left, 1);
    first.hold = legacy(first.hold);
    s = reload(first);
    assert.equal(enteringStory(s), undefined);
    assert.equal(s.hold?.left, 1);
    assert.equal(s.hold?.total, 2);
    assert(start(s, "strong", () => 0.99));
    assert(stop(s, 0));
    assert(stop(s, 2));
    const final = reload(s);
    assert.deepEqual(final.spin, s.spin);
    assert.deepEqual(balances(final), balances(s));
    finish(final);
    assert.equal(final.hits, 1);
    assert.equal(final.bonusType, "double");
    assert.equal(final.resume, phase === "intro" ? 50 : 49);
    assert.equal(final.verdict?.story, s.hold.story);
  }
});

await test("残り1Gでストーリーを外したときも、区間の終了と最初の1Gの結果表示を両立する", () => {
  for (const [phase, , upper] of sections) {
    let s = live(phase, 1, upper);
    assert(start(s, "replay", () => 0.35));
    finish(s);
    assert(s.hold?.story);
    const { story, total } = s.hold;
    assert(total);
    for (let turn = 0; turn < total; turn++) {
      assert.equal(s.left, 1);
      play(s, "miss");
    }
    s = reload(s);
    const encore = phase === "main";
    assert.equal(s.phase, encore ? "st" : "");
    assert.equal(s.mode, encore ? "rush" : "normal");
    assert.equal(s.left, encore ? 10 : 0);
    const miss = { won: false, kind: "hold", story };
    assert.deepEqual(s.verdict, miss);
    play(s, "miss");
    assert.deepEqual(reload(s).resultNotice, miss);
    assert.equal(s.left, encore ? 9 : 0);
    assert.equal(s.games, total + 2);
  }
});
