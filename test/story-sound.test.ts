import { test } from "node:test";
import assert from "node:assert/strict";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import { finalLeverCue } from "../src/engine/signal.ts";
import { cutSounds } from "../src/sample-bank.ts";
import { cabinetPlayer } from "../src/samples.ts";
import type { GameState, FinalCut } from "../src/engine/types.ts";
import { lastShot } from "../src/st-shot.ts";
import { storyAccent } from "../src/st-story.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { snapshot } from "./support.ts";

const restore = (s: GameState) => readTransfer(writeTransfer(snapshot(s))).s;
const miss = () => 0.98;

await test("決着の一音はST最終レバーだけ。昇格との同時発音と第1停止のカットインは別々", () => {
  for (const phase of ["intro", "main", "st"] as const) {
    for (const peak of [1, 2, 3, 4, 5] as const) {
      for (const cut of ["none", "normal", "red"] as const) {
        const s = initial();
        s.phase = phase;
        s.mode = "rush";
        s.left = 4;
        s.hold = {
          story: "answer",
          prize: peak === 5 ? "bonus" : "",
          left: 2,
          total: 2,
          part: -1,
          peak,
          cut,
        };
        assert.equal(finalLeverCue(s), "");
        assert(start(s, "miss", miss));
        assert.equal(finalLeverCue(s), "");
        for (const i of [0, 1, 2]) assert(stop(s, i));
        assert(maxBet(s));
        assert.equal(finalLeverCue(s), "");
        assert(start(s, "miss", miss));
        assert.equal(finalLeverCue(s), "buildUp");
        assert.equal(storyAccent(s), peak > 1);
        assert.equal(lastShot(s, false, false), undefined);
        assert(stop(s, 2));
        assert.equal(finalLeverCue(s), "");
        const resumed = restore(s);
        assert.equal(finalLeverCue(resumed), "");
        assert.equal(
          lastShot(resumed, false, false)?.cut,
          cut === "none" ? undefined : cut,
        );
        assert(!stop(resumed, 2));
        assert(stop(resumed, 1));
        assert.equal(lastShot(resumed, false, false), undefined);
        assert(stop(resumed, 0));
        assert.equal(finalLeverCue(resumed), "");
        assert.equal(resumed.verdict?.won, peak === 5);
        assert(start(resumed, "miss", miss));
        assert.equal(finalLeverCue(resumed), "");
      }
    }
  }
});

await test("演出オフ・オート時は決着レバーの音だけ。静止画のカットインでも通常と赤を区別", () => {
  for (const cut of ["normal", "red"] satisfies FinalCut[]) {
    for (const moviesMode of ["all", "major", "off"] as const) {
      for (const auto of [true, false]) {
        const s = initial();
        s.mode = "rush";
        s.phase = "st";
        s.left = 4;
        s.moviesMode = moviesMode;
        s.hold = {
          story: "count",
          prize: "",
          left: 1,
          total: 3,
          part: -1,
          cut,
        };
        assert(start(s, "miss", miss));
        assert.equal(finalLeverCue(s), "buildUp");
        assert(stop(s, 1));
        const shot = lastShot(s, auto, true);
        if (auto || moviesMode === "off") assert.equal(shot, undefined);
        else {
          assert(shot?.still);
          assert.equal(
            cutSounds[shot.cut],
            cut === "normal" ? "impact" : "hotCut",
          );
        }
      }
    }
  }
});

await test("最終カットは決着レバー音の余韻を短く切る。停止音と枠色の音は残す", async () => {
  const hits: { key: string; stops: number[] }[] = [];
  const player = cabinetPlayer<{ duration: number; name: string }, null>(
    async (receive) => {
      for (const name of [
        "buildUp",
        "impact",
        "hotCut",
        "reelStop",
        "session",
      ] as const)
        receive(name, { level: 0.1, buffer: { duration: 4, name } });
    },
    (_, sample) => {
      const stops: number[] = [];
      hits.push({ key: sample.buffer.name, stops });
      return (duration) => stops.push(duration);
    },
  );
  player.playCue("buildUp", null);
  player.playCue("session", null);
  player.playCue("reelStop", null);
  player.playCue(cutSounds.normal, null);
  player.playCue(cutSounds.red, null);
  player.playCue(cutSounds.red, null);
  assert.deepEqual(hits, [
    { key: "buildUp", stops: [0.025] },
    { key: "session", stops: [] },
    { key: "reelStop", stops: [] },
    { key: "impact", stops: [0.025] },
    { key: "hotCut", stops: [0.025] },
    { key: "hotCut", stops: [] },
  ]);
  player.silenceSamples();
  assert.ok(hits.every(({ stops }) => stops.at(-1) === 0));
});
