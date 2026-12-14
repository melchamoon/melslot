import { test } from "node:test";
import assert from "node:assert/strict";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import { finalLeverCue, payoutCue } from "../src/engine/signal.ts";
import { cutSounds } from "../src/sample-bank.ts";
import { cabinetPlayer } from "../src/samples.ts";
import type { GameState, FinalCut } from "../src/engine/types.ts";
import { lastShot } from "../src/st-shot.ts";
import { storyAccent, storyCue } from "../src/st-story.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { snapshot } from "./support.ts";

const restore = (s: GameState) => readTransfer(writeTransfer(snapshot(s))).s;
const miss = () => 0.98;

await test("決着のレバーは全色で枠音を重ねず、第1停止のカットインと区別する", () => {
  for (const phase of ["intro", "main", "st"] as const) {
    for (const [peak, total] of [
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 6],
    ] as const) {
      for (const cut of ["none", "normal", "red"] as const) {
        const s = initial();
        s.phase = phase;
        s.mode = "rush";
        s.left = 4;
        s.hold = {
          story: "answer",
          prize: peak === 5 ? "bonus" : "",
          left: total,
          total,
          part: -1,
          peak,
          cut,
        };
        for (let step = 1; step <= peak; step++) {
          assert.equal(finalLeverCue(s), "");
          assert(start(s, "miss", miss));
          assert.equal(finalLeverCue(s), "");
          assert.equal(storyCue(s), step === 5 ? "impact" : "session");
          for (const i of [0, 1, 2]) {
            assert(stop(s, i));
            assert.equal(storyAccent(s), false);
            assert.equal(lastShot(s, false, false), undefined);
          }
        }
        assert(maxBet(s));
        assert.equal(finalLeverCue(s), "");
        assert(start(s, "miss", miss));
        assert.equal(finalLeverCue(s), "buildUp");
        assert.equal(storyAccent(s), false);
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

await test("Vは赤まで通常の枠音、虹だけインパクト、決着レバーで上昇音、第1停止で指定カットだけを再生", () => {
  for (const phase of ["intro", "main", "st"] as const)
    for (const cut of ["none", "normal", "red"] as const) {
      const s = initial();
      s.mode = "rush";
      s.phase = phase;
      s.left = 2;
      s.hold = {
        story: "unison",
        peak: 5,
        total: 6,
        left: 6,
        part: -1,
        prize: "",
        pending: true,
        right: { floor: "bonus" },
        guaranteed: true,
        cut,
      };
      for (let i = 1; i <= 6; i++) {
        assert(maxBet(s));
        assert.equal(storyAccent(s), false);
        assert.equal(finalLeverCue(s), "");
        assert(start(s, "miss", miss));
        assert.equal(
          storyCue(s),
          i === 6 ? "" : i === 5 ? "impact" : "session",
        );
        assert.equal(finalLeverCue(s), i === 6 ? "buildUp" : "");
        assert.equal(lastShot(s, false, false), undefined);
        for (const [n, reel] of [1, 0, 2].entries()) {
          assert(stop(s, reel));
          assert.equal(storyAccent(s), false);
          assert.equal(finalLeverCue(s), "");
          const expected =
            i === 6 && n === 0 && cut !== "none" ? cut : undefined;
          assert.equal(lastShot(s, false, false)?.cut, expected);
          const resumed = restore(s);
          assert.equal(lastShot(resumed, false, false)?.cut, expected);
          assert.equal(finalLeverCue(resumed), "");
          assert.equal(storyAccent(resumed), false);
        }
      }
      assert.equal(s.verdict?.won, true);
    }
});

await test("赤から虹に上がるレバーは途中当選でもインパクト。強セッション目の実入賞は別に鳴る", () => {
  for (const phase of ["intro", "main", "st"] as const) {
    for (const late of [false, true]) {
      let s = initial();
      s.mode = "rush";
      s.phase = phase;
      s.left = 5;
      if (late) {
        // The last red lever can extend the story before settlement
        // commits the new right and peak. Use the displayed frame.
        s.hold = {
          story: "answer",
          pending: true,
          part: 0,
          prize: "",
          total: 5,
          left: 2,
          peak: 4,
          onWin: 5,
        };
      } else {
        assert(start(s, "", () => 0.0001));
        for (const reel of [0, 1, 2]) assert(stop(s, reel));
        assert(s.hold?.guaranteed);
      }
      for (let i = late ? 4 : 1; i <= 4; i++) {
        assert(start(s, "", miss));
        assert.equal(storyCue(s), "session");
        for (const reel of [0, 1, 2]) assert(stop(s, reel));
      }
      s = restore(s);
      assert.equal(storyCue(s), "");
      assert(start(s, "", () => 0.0001));
      const spin = s.spin;
      assert(spin && spin.role === "strong" && !spin.forced);
      assert.equal(storyCue(s), "impact");
      assert.equal(finalLeverCue(s), "");
      assert(!start(s, "", miss));
      for (const reel of [2, 0, 1]) {
        assert(stop(s, reel));
        assert.equal(storyCue(s), "");
        assert.equal(payoutCue(s, spin), reel === 1 ? "session" : "");
      }
      s = restore(s);
      assert.equal(storyCue(s), "");
      assert(start(s, "", miss));
      assert.equal(storyCue(s), "");
      assert.equal(finalLeverCue(s), "buildUp");
    }
  }
});
