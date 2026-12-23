import assert from "node:assert/strict";
import { test } from "node:test";
import { filmScore } from "../src/debug/film-sound.ts";
import type { Preview } from "../src/debug/view.ts";
import type { Music } from "../src/zone-music.ts";

function preview(clip: Preview, fx = 65, cabinetMusic: Music = "normal") {
  const log: string[] = [];
  const score = filmScore(clip, {
    openTrial() {
      log.push("open");
      return () => log.push("close");
    },
    previewEntrance(mode) {
      log.push("enter:" + mode);
      return () => log.push("leave:" + mode);
    },
    previewSample(key) {
      log.push(key);
      return () => log.push("stop:" + key);
    },
    levels: { fx },
    cabinetMusic,
  });
  return { score, log };
}

await test("演出プレビュー11種に現行の曲とST突入音を割り当てる", () => {
  const cases = {
    drum: ["songDrum", "enter:songDrum"],
    guitar: ["songGuitar", "enter:songGuitar"],
    duo: ["songDuo", "enter:songDuo"],
    session: ["session", "reveal"],
    "high-session": ["session", "reveal"],
    "wa-session": ["festival", "reveal"],
    live: [null, "stEntry"],
    finale: ["finale", ""],
    "stage-drum": ["originalBonus", ""],
    "stage-guitar": ["originalBonus", ""],
    "stage-duo": ["originalBonus", ""],
  } satisfies Record<Preview, [string | null, string]>;
  for (const clip of [
    "drum",
    "guitar",
    "duo",
    "session",
    "high-session",
    "wa-session",
    "live",
    "finale",
    "stage-drum",
    "stage-guitar",
    "stage-duo",
  ] as const) {
    const [track, cue] = cases[clip];
    const { score, log } = preview(clip);
    assert.equal(score.track, track, clip);
    assert.equal(score.original, clip === "finale", clip);
    assert.deepEqual(log, ["open", ...(cue ? [cue] : [])], clip);
    const rate = clip.startsWith("stage-") ? 155 / 120 : 1;
    assert.ok(Math.abs(score.rate - rate) < 1e-12, clip);
    score.dispose();
    if (["stEntry", "reveal", "jackpot"].includes(cue))
      assert.equal(log.at(-2), "stop:" + cue, clip);
    if (cue.startsWith("enter:"))
      assert.equal(log.at(-2), cue.replace("enter", "leave"), clip);
    assert.equal(log.at(-1), "close", clip);
  }
});

await test("3つの演奏映像は表示中のボーナス曲で8拍。ST中や未決定なら従来曲", () => {
  for (const [playing, expected, bpm] of [
    ["singleBonus", "singleBonus", 120],
    ["blueBonus", "blueBonus", 155],
    ["originalBonus", "originalBonus", 155],
    ["driveBonus", "driveBonus", 165],
    ["live", "originalBonus", 155],
    ["encore", "originalBonus", 155],
  ] as const) {
    for (const clip of ["stage-drum", "stage-guitar", "stage-duo"] as const) {
      const { score, log } = preview(clip, 65, playing);
      assert.equal(score.track, expected);
      assert.ok(Math.abs(score.rate - bpm / 120) < 1e-12);
      score.dispose();
      assert.deepEqual(log, ["open", "close"]);
    }
  }
});

await test("ライブ開幕はSEゼロでSTの実曲に切り替える", () => {
  const { score, log } = preview("live", 0);
  assert.equal(score.track, "live");
  assert.deepEqual(log, ["open"]);
  score.dispose();
  assert.deepEqual(log, ["open", "close"]);
});

await test("セッションの試写は着地で一度だけ昇格音を鳴らし、停止後は鳴らさない", () => {
  for (const clip of ["session", "high-session", "wa-session"] as const) {
    const { score, log } = preview(clip);
    score.land();
    score.land();
    score.dispose();
    score.land();
    assert.deepEqual(log, [
      "open",
      "reveal",
      "rise",
      "stop:reveal",
      "stop:rise",
      "close",
    ]);
    const canceled = preview(clip);
    canceled.score.dispose();
    canceled.score.land();
    assert.deepEqual(canceled.log, ["open", "reveal", "stop:reveal", "close"]);
  }
});
