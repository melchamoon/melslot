import { decideJudge, openJudge } from "../src/engine/live-judge.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { initial, start, stop } from "../src/engine/game.ts";
import { moveTotal } from "../src/engine/story-lights.ts";
import { enteringStory } from "../src/engine/hold-story.ts";
import { victoryCue } from "../src/engine/sound-cues.ts";
import { rushDraw } from "../src/engine/rush.ts";
import type { GameState, Flag } from "../src/engine/types.ts";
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
        for (const stLamp of [0, 1, 2]) {
          s.stLamps[part] = stLamp;
          const lv = instrument ? 2 : Math.max(stLamp, phase === "st" ? 1 : 0);
          const weight = phase === "main" ? 1.2 : 1;
          const win = Math.min(1, [low * weight, high * weight, 1][lv]);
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
            assert.equal(moveTotal(hold.move!), hold.total);
            assert(hold.total && hold.story);
            assert.equal(hold.left, hold.total);
          }
        }
      }
});

await test("設定6では区間別の当選率を入口とHOLDに適用し、発展条件とVを保つ", () => {
  for (const [phase, upper, winningRoll, losingRoll] of [
    ["intro", false, 0.099, 0.101],
    ["main", false, 0.14, 0.142],
    ["main", true, 0.148, 0.15],
    ["st", false, 0.229, 0.231],
    ["st", true, 0.262, 0.263],
  ] as const) {
    const s = live(phase, 10, upper);
    s.setting = 6;
    assert(rushDraw(s, "replay", () => winningRoll)?.hold?.right);
    const missed = rushDraw(s, "replay", () => losingRoll)?.hold;
    assert(missed && !missed.right);
    assert.equal(!!rushDraw(s, "replay", () => 0.4)?.hold, phase === "st");
    s.hold = { ...missed, left: 1 };
    assert(rushDraw(s, "replay", () => winningRoll)?.right);
    assert(!rushDraw(s, "replay", () => losingRoll)?.right);
    s.hold = null;
    s.stLamps[0] = 2;
    assert(rushDraw(s, "replay", () => 0.99)?.hold?.guaranteed);
  }
});

await test("アンコールの自然抽選は全対象で最終Gからも発展し、Vは対応する停止で告知される", () => {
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
        const cues = [2, 0, 1].map((i) => {
          assert(stop(s, i));
          return victoryCue(s, spin);
        });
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
        if (role === "middleCherry") {
          assert.deepEqual(cues, ["", "", ""]);
          assert.equal(first.parody?.id, "shinken");
          continue;
        }
        const onLeft = role === "cherry" || role === "melon";
        assert.deepEqual(cues, [
          "",
          v && onLeft ? "victory" : "",
          v && !onLeft ? "victory" : "",
        ]);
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

await test("各STで中段チェリーからW以上。青優遇後も本抽選前に種類が決まらない", () => {
  for (const [phase, left, upper, resume] of sections)
    for (const promotions of [0, 1, 2]) {
      let s = live(phase, left, upper);
      play(s, "middleCherry");
      assert.equal(moveTotal(s.hold!.move!), s.hold?.total);
      assert.equal(s.hold?.guaranteed, true);
      assert.equal(s.hold?.middle, true);
      assert.equal(s.points, 1000);
      assert.equal(s.upperTicket, !upper);
      assert(s.hold?.total);
      for (let i = 0; i < 9; i++) {
        s = reload(s);
        play(s, i < promotions ? "strong" : "miss");
      }
      assert.equal(s.bonusType, "");
      assert.equal(s.judge?.floor, "double");
      assert.equal(s.judge?.boost, promotions || undefined);
      assert.equal(s.hits, 1);
      assert.equal(s.resume, resume);
      assert.equal(s.upperTicket, !upper);
      assert.equal(s.judge?.middle, true);
      assert.deepEqual(s.verdict, { won: true, kind: "judge", clip: "bonus" });
      play(s, "miss");
      assert(openJudge(s));
      const blue = reload(s);
      assert(decideJudge(blue, () => 0.01));
      assert.equal(blue.bonusType, "blue");
      assert(decideJudge(s, () => 0.99));
      assert.equal(s.bonusType, "double");
      assert.equal(s.left, 200);
    }
});

await test("残り1Gでストーリーを外したときも、区間の終了と最初の1Gの結果表示を両立する", () => {
  for (const [phase, , upper] of sections) {
    let s = live(phase, 1, upper);
    assert(start(s, "replay", () => 0.35));
    finish(s);
    assert(s.hold?.story);
    const { story, total, move, peak } = s.hold;
    assert(total);
    for (let turn = 0; turn < total; turn++) {
      assert.equal(s.left, 1);
      play(s, "miss");
    }
    s = reload(s);
    // The section ends only after the failure card's game.
    assert.equal(s.phase, phase);
    assert.equal(s.mode, "rush");
    assert.equal(s.left, 1);
    const miss = { won: false, kind: "hold", story, move, rim: peak };
    assert.deepEqual(s.verdict, miss);
    play(s, "miss");
    assert.deepEqual(reload(s).resultNotice, miss);
    const encore = phase === "main";
    assert.equal(s.phase, encore ? "st" : "");
    assert.equal(s.mode, encore ? "rush" : "normal");
    assert.equal(s.left, encore ? 10 : 0);
    assert.equal(s.games, total + 2);
  }
});
