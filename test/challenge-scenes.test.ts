import assert from "node:assert/strict";
import test from "node:test";
import {
  challengeFrame,
  readyCut,
  tracks,
  type Track,
} from "../src/challenge-scenes.ts";
import { applyPracticeDetails } from "../src/debug/practice.ts";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import { practiceDisplay, songEnded } from "../src/engine/practice.ts";
import type { Cue, GameState } from "../src/engine/types.ts";
import { playLine } from "../src/play-lines.ts";
import {
  beforeSettlement,
  displayedScene,
  holdScene,
} from "../src/scene-view.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { snapshot } from "./support.ts";

function project(state: GameState) {
  const s = displayedScene(state);
  const cue = practiceDisplay(s);
  return challengeFrame(cue, s.spin?.stopped.length, songEnded(s));
}
function restore(s: GameState) {
  return readTransfer(writeTransfer(snapshot(s))).s;
}
function lever(s: GameState) {
  assert(start(s, "miss", () => 0.98));
  delete s.scene;
}
function finish(s: GameState) {
  const before = beforeSettlement(s);
  for (const i of [1, 2, 0]) assert(stop(s, i));
  holdScene(s, before);
}

await test("8・16Gを最後まで練習に使い、次のレバーから3Gの全12操作で構図を変える", () => {
  for (const track of tracks) {
    for (const game of [8, 16]) {
      const s = initial();
      assert(start(s, "practice8", () => 0.98));
      assert(applyPracticeDetails(s, "practice8", { game, track }));
      finish(s);
      lever(s);
      assert.equal(project(s), undefined);
      finish(s);
      assert.equal(project(s), undefined);
      assert(maxBet(s));
      assert.equal(project(restore(s)), undefined);
      let previous;
      for (const n of [0, 1, 2]) {
        lever(s);
        const before = beforeSettlement(s);
        const opening = playLine(s);
        for (const [step, i] of [null, 2, 0, 1].entries()) {
          if (i !== null) assert(stop(s, i));
          if (step === 3) holdScene(s, before);
          const shot = project(s);
          assert(shot);
          assert.equal(shot.track, track);
          assert.equal(shot.index, 4 * n + step);
          assert.deepEqual(project(restore(s)), shot);
          const current = [shot.cut, shot.zoom, shot.accent];
          assert.notDeepEqual(current, previous);
          previous = current;
          if (step < 2) assert.deepEqual(playLine(s), opening);
          if (step === 2) assert.notEqual(playLine(s).speaker, opening.speaker);
          if (step === 3) {
            assert(maxBet(s));
            assert.deepEqual(project(s), shot);
          }
        }
      }
      assert.equal(s.verdict?.won, true);
      lever(s);
      assert.equal(project(s), undefined);
    }
  }
});
await test("継続・成功・失敗で同じ絵と掛け合い。手順や字幕で抽選を引き直さない", () => {
  for (const track of tracks) {
    const variations = [];
    for (const choice of ["retry", "miss", "win"] as const) {
      const s = initial();
      assert(start(s, "practice8", () => 0.98));
      assert(
        applyPracticeDetails(s, "practice8", {
          game: 8,
          songGame: 1,
          track,
          route: choice === "retry" ? "retry" : "short",
          prize: choice === "miss" ? "" : "cz",
        }),
      );
      finish(s);
      const views = [];
      for (let n = 0; n < 3; n++) {
        lever(s);
        const before = beforeSettlement(s);
        const order =
          choice === "retry"
            ? [1, 2, 0]
            : choice === "win"
              ? [2, 0, 1]
              : [0, 1, 2];
        for (const i of order) {
          const frozen = structuredClone(s);
          const view = displayedScene(s);
          views.push([project(s), playLine(view)]);
          assert.equal(playLine({ ...view, subtitles: "off" }).text, "");
          assert.deepEqual(s, frozen);
          assert(stop(s, i));
        }
        holdScene(s, before);
        views.push(project(s));
      }
      variantsCheck(s, choice);
      variations.push(views);
    }
    assert.deepEqual(variations[0], variations[1]);
    assert.deepEqual(variations[1], variations[2]);
  }
});
function variantsCheck(s: GameState, choice: "retry" | "miss" | "win") {
  assert(s.verdict);
  assert.equal(s.verdict.won, choice === "win");
  if (!s.verdict.won) {
    assert.equal(s.verdict.kind, "song");
    assert.equal(!!s.verdict.continued, choice === "retry");
  }
  assert.equal(project(s)?.index, 11);
}
await test("遅れて届いた別パートを単独では使わず、静止設定と最後の余韻を保つ", () => {
  const all = new Set(tracks);
  for (const track of tracks) {
    const cue: Cue = { track, left: 3, prize: "" };
    const split = challengeFrame(cue, 2, false)!;
    const onlyOther = new Set(tracks.filter((other) => other !== track));
    assert.equal(readyCut(split, onlyOther, false), undefined);
    assert.equal(readyCut(split, new Set<Track>([track]), false), track);
    assert.equal(readyCut(split, all, false), "split");
    assert.equal(readyCut(split, all, true), track);
    const end = challengeFrame({ ...cue, left: 1 }, undefined, true)!;
    assert.equal(readyCut(end, all, false), undefined);
    assert.equal(readyCut(end, all, true), undefined);
  }
});
await test("押すたびの光は曲に合わせ、強い縁の光は確定済みの2段の目盛りだけで決める", () => {
  const acts = [];
  for (const track of tracks) {
    const cue: Cue = {
      track,
      left: 3,
      prize: "high",
      course: {
        route: "short",
        target: 16,
        previous: [0, 0, 0, 0, 0, 0, 0, 0],
        marks: [0, 0, 1, 2, 0, 0, 0, 0],
        nextHint: 3,
      },
    };
    const shot = challengeFrame(cue, 1, false)!;
    assert.equal(shot.bright, false);
    acts.push(shot.cut);
    cue.course!.previous = [1, 0, 0, 1, 0, 0, 0, 0];
    assert.equal(challengeFrame(cue, 1, false)?.bright, true);
    cue.course!.previous = [3, 0, 0, 0, 0, 0, 0, 0];
    assert.equal(challengeFrame(cue, 1, false)?.bright, true);
  }
  assert.deepEqual(acts, ["drum", "guitar", "drum"]);
});
