import assert from "node:assert/strict";
import { test } from "node:test";
import { clips, isClip } from "../src/collection.ts";
import { filmScore } from "../src/debug/film-sound.ts";
import { reverseMoves } from "../src/reveal-timing.ts";
import { atTracks, type AtTrack } from "../src/tracks.ts";
import type { Film } from "../src/film-titles.ts";
import type { Music } from "../src/zone-music.ts";

function preview(
  clip: Film,
  fx = 65,
  setlist: AtTrack | "auto" = "auto",
  cabinetMusic: Music = "normal",
) {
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
    cabinetMusic,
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
    legend: ["driveBonus", ""],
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
    assert.equal(!!score.watch, clip === "session" || clip === "legend", clip);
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

await test("3つの演奏映像は表示中のボーナス曲で8拍。ST中や未決定なら従来曲", () => {
  for (const [playing, expected, bpm] of [
    ["singleBonus", "singleBonus", 120],
    ["blueBonus", "blueBonus", 155],
    ["originalBonus", "originalBonus", 155],
    ["driveBonus", "driveBonus", 165],
    ["live", "originalBonus", 155],
    ["upper", "originalBonus", 155],
  ] as const) {
    for (const clip of ["stage-drum", "stage-guitar", "stage-duo"] as const) {
      const { score, log } = preview(clip, 65, "upper", playing);
      assert.equal(score.track, expected);
      assert.ok(Math.abs(score.rate - bpm / 120) < 1e-12);
      score.dispose();
      assert.deepEqual(log, ["open", "close"]);
    }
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

function audition(clip: "session" | "legend" = "session", launch = true) {
  const { score, log } = preview(clip);
  const page = Object.assign(new EventTarget(), { hidden: false });
  const video = Object.assign(new EventTarget(), {
    currentTime: 0,
    paused: false,
    seeking: false,
    ended: false,
    hidden: false,
    readyState: 4,
    playbackRate: 1,
    ownerDocument: page,
  });
  assert.ok(score.watch);
  score.watch(video);
  const emit = (event: string) => video.dispatchEvent(new Event(event));
  if (launch) emit("playing");
  return { video, page, emit, score, log };
}

await test("描画も timeupdate も止まっていても、映像が着地に進んだときだけ一度鳴る", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const landing = Math.max(
    ...reverseMoves([0, 0, 1], "session").map(({ duration }) => duration),
  );
  assert.equal(landing, 1680);
  const { video, emit, score, log } = audition();
  video.currentTime = 1.679;
  t.mock.timers.tick(landing);
  assert.deepEqual(log, ["open", "reveal"]);
  video.currentTime = 1.68;
  t.mock.timers.tick(12);
  assert.deepEqual(log, ["open", "reveal", "rise"]);
  for (const time of [1.682, 0, 1.68]) {
    video.currentTime = time;
    emit("playing");
    emit("timeupdate");
  }
  score.dispose();
  assert.deepEqual(log, [
    "open",
    "reveal",
    "rise",
    "stop:reveal",
    "stop:rise",
    "close",
  ]);
});

await test("描画が遅れても動画の通知で補完し、320ms以上遅れた着地は破棄する", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  for (const time of [1.68, 1.999, 2, 2.4]) {
    const { video, emit, score, log } = audition();
    video.currentTime = time;
    emit("timeupdate");
    video.currentTime = 1.68;
    emit("timeupdate");
    t.mock.timers.tick(2000);
    assert.equal(log.filter((x) => x === "rise").length, time < 2 ? 1 : 0);
    score.dispose();
  }
});

await test("離脱・非表示・シーク・一時停止中に通過した着地は復帰後も鳴らさない", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  for (const route of ["close", "hide", "seek", "pause"]) {
    const { video, page, emit, score, log } = audition();
    video.currentTime = 1.67;
    if (route === "close") score.dispose();
    if (route === "hide") {
      page.hidden = true;
      page.dispatchEvent(new Event("visibilitychange"));
    }
    if (route === "seek") {
      video.seeking = true;
      emit("seeking");
    }
    if (route === "pause") {
      video.paused = true;
      emit("pause");
    }
    video.currentTime = 1.71;
    emit("timeupdate");
    t.mock.timers.tick(2000);
    page.hidden = video.paused = video.seeking = false;
    page.dispatchEvent(new Event("visibilitychange"));
    emit("playing");
    emit("timeupdate");
    assert.equal(log.includes("rise"), false, route);
    if (route !== "close") score.dispose();
  }
});

await test("一時停止前に未到達なら、復帰後も動画の残り時間に合わせて着地する", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { video, emit, score, log } = audition();
  video.currentTime = 1;
  video.paused = true;
  emit("pause");
  t.mock.timers.tick(3000);
  video.paused = false;
  emit("playing");
  t.mock.timers.tick(679);
  assert.deepEqual(log, ["open", "reveal"]);
  video.currentTime = 1.68;
  t.mock.timers.tick(1);
  assert.deepEqual(log, ["open", "reveal", "rise"]);
  score.dispose();
});

await test("DUAL DRIVEの試写は曲の準備後に最初の再生でだけサイレン。復帰と取り消しで鳴り直さない", () => {
  const { emit, score, log } = audition("legend", false);
  assert.equal(score.track, "driveBonus");
  assert.equal(score.rate, 1);
  assert.deepEqual(log, ["open"]);
  emit("playing");
  emit("pause");
  emit("playing");
  emit("timeupdate");
  assert.deepEqual(log, ["open", "sirenHigh"]);
  score.dispose();
  assert.deepEqual(log, ["open", "sirenHigh", "stop:sirenHigh", "close"]);
  const cold = audition("legend", false);
  cold.score.dispose();
  cold.emit("playing");
  assert.deepEqual(cold.log, ["open", "close"]);
});
