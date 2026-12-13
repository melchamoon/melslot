import assert from "node:assert/strict";
import { test } from "node:test";
import { clips, isClip } from "../src/collection.ts";
import { filmScore } from "../src/debug/film-sound.ts";
import { reverseMoves } from "../src/reveal-timing.ts";
import { atTracks, type AtTrack } from "../src/tracks.ts";
import type { Film } from "../src/film-titles.ts";

function preview(clip: Film, fx = 65, setlist: AtTrack | "auto" = "auto") {
  const log: string[] = [];
  const score = filmScore(clip, {
    openTrial() {
      log.push("open");
      return () => log.push("close");
    },
    chime: (key) => log.push("chime:" + key),
    previewSample(key) {
      log.push(key);
      return () => log.push("stop:" + key);
    },
    levels: { fx },
    setlist,
  });
  return { score, log };
}

await test("演出プレビュー18本に現行の曲、ST突入音、大当り音を割り当てる", () => {
  const films = [
    "opening",
    ...Object.keys(clips),
    "stage-drum",
    "stage-guitar",
    "stage-duo",
  ];
  const cases = {
    opening: ["normal", ""],
    drum: ["songDrum", "chime:drum"],
    guitar: ["songGuitar", "chime:guitar"],
    duo: ["songDuo", "chime:duo"],
    session: ["session", "reveal"],
    live: [null, "stEntry"],
    bonus: [null, "jackpot"],
    double: [null, "jackpot"],
    episode: [null, "jackpot"],
    blue: [null, "jackpot"],
    encore: [null, "stEntry"],
    countdown: [null, "jackpot"],
    premium: [null, "jackpot"],
    legend: [null, "jackpot"],
    finale: ["finale", ""],
    "stage-drum": ["originalBonus", ""],
    "stage-guitar": ["originalBonus", ""],
    "stage-duo": ["originalBonus", ""],
  } satisfies Record<Film, [string | null, string]>;
  assert.deepEqual(Object.keys(cases).sort(), films.sort());
  for (const clip of Object.keys(cases)) {
    assert.ok(
      isClip(clip) ||
        clip === "opening" ||
        clip === "stage-drum" ||
        clip === "stage-guitar" ||
        clip === "stage-duo",
    );
    const [track, cue] = cases[clip];
    const { score, log } = preview(clip);
    assert.equal(score.track, track, clip);
    assert.equal(score.original, ["opening", "finale"].includes(clip), clip);
    assert.deepEqual(log, ["open", ...(cue ? [cue] : [])], clip);
    const rate = clip.startsWith("stage-") ? 155 / 120 : 1;
    assert.ok(Math.abs(score.rate - rate) < 1e-12, clip);
    score.dispose();
    if (["stEntry", "reveal", "jackpot"].includes(cue))
      assert.equal(log.at(-2), "stop:" + cue, clip);
    assert.equal(log.at(-1), "close", clip);
  }
});

await test("ライブ開幕・アンコールはSEゼロでSTの実曲に切り替える", () => {
  for (const clip of ["live", "encore"] as const) {
    const { score, log } = preview(clip, 0);
    assert.equal(score.track, "live");
    assert.deepEqual(log, ["open"]);
    score.dispose();
    assert.deepEqual(log, ["open", "close"]);
    for (const track of atTracks) {
      const selected = preview(clip, 0, track);
      assert.equal(selected.score.track, track);
      selected.score.dispose();
      assert.deepEqual(selected.log, ["open", "close"]);
    }
  }
});

await test("セッションの試聴では花が揃う実時刻に一度だけ昇格音。停止後とシーク直後には鳴らさない", () => {
  const landing =
    Math.max(
      ...reverseMoves([0, 0, 1], "session").map(({ duration }) => duration),
    ) / 1000;
  assert.equal(landing, 1.68);
  const { score, log } = preview("session");
  score.tick(landing - 0.001);
  assert.deepEqual(log, ["open", "reveal"]);
  for (const t of [landing, landing + 0.002, 0, landing]) score.tick(t);
  assert.deepEqual(log, ["open", "reveal", "rise"]);
  score.dispose();
  assert.deepEqual(log, [
    "open",
    "reveal",
    "rise",
    "stop:reveal",
    "stop:rise",
    "close",
  ]);
  for (const skip of [false, true]) {
    const replay = preview("session");
    if (skip) replay.score.tick(2.4);
    else replay.score.dispose();
    replay.score.tick(landing);
    assert.equal(replay.log.includes("rise"), false);
  }
});
