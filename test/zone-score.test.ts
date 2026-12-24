import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import {
  loopGain,
  musicPlan,
  prepareFanfare,
  speechLift,
} from "../src/zone-music.ts";
import { clearBonusTrack } from "../src/bonus-track.ts";
import type { GameState } from "../src/engine/types.ts";
import { climbGames } from "../src/engine/climb.ts";
import { flightOver } from "../src/engine/legend.ts";
import { decideJudge, openJudge } from "../src/engine/live-judge.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { finishDriveJudge, snapshot } from "./support.ts";
import { beforeSettlement, holdScene } from "../src/scene-view.ts";
import { partNames, parts, readScore } from "../src/zone-score.ts";

await test("遊技用の8曲は元のフレーム数でループし、曲と譜面を一つのパックから復元する", async () => {
  const file = await readFile(
    new URL("../assets/stage.score", import.meta.url),
  );
  assert(!file.includes("RIFF"));
  assert(!file.includes("OpusHead"));
  const scores = await readScore(Uint8Array.from(file).buffer);
  assert.deepEqual([...scores.keys()], partNames);
  assert.deepEqual(
    [...scores.values()].map((entry) => entry.frames),
    [1451521, 1881600, 1638814, 2716750, 2194245, 951372, 1032585, 846720],
  );
  for (const part of partNames) {
    const { encoded } = scores.get(part)!;
    assert(!file.includes(Buffer.from(encoded)));
    assert.equal(new TextDecoder().decode(encoded.subarray(0, 4)), "OggS");
    assert(
      parts[part].gain > 0 &&
        parts[part].gain <=
          (part === "stChance" || part === "starMine" ? 1 : 0.85),
    );
  }
  await assert.rejects(
    readScore(Uint8Array.from(file.subarray(0, 100)).buffer),
  );
});

await test("町と夜の公園の遊技曲は4割、特訓場は6割3分、ボーナス確定の曲は1.1倍。STとチャンスゾーンは試写でも同じ「中」の音量にする", () => {
  const s = initial();
  assert.equal(loopGain(musicPlan(s).mode, true), 0.4);
  s.boost = 17;
  s.boostView = "stage";
  assert.equal(musicPlan(s).mode, "training");
  assert.equal(loopGain(musicPlan(s).mode, true), 0.63);
  assert.equal(parts.park.gain, 0.85);
  assert.equal(loopGain("park", true), 0.34);
  const middle = [
    ["rehearsal", 0.44],
    ["session", 0.45],
    ["festival", 0.35],
    ["live", 0.39],
    ["encore", 0.25],
    ["stChance", 0.52],
    ["songDrum", 0.59],
    ["songGuitar", 0.55],
    ["songDuo", 0.61],
  ] as const;
  for (const [id, gain] of middle)
    for (const playing of [true, false])
      assert.equal(loopGain(id, playing), gain, id);
  for (const id of ["normal", "training", "judgeIntro", "finale"] as const)
    assert.equal(loopGain(id, false), 1);
  assert.equal(loopGain("finale", true), 1);
  assert.equal(loopGain("judgeIntro", true), 1.1);
  assert.equal(loopGain("park", false), 0.85);
  assert.equal(loopGain("starMine", true), 1);
  assert.equal(loopGain("starMine", false), 1);
  assert.equal(loopGain("driveBonus", true), 0.39);
  assert.equal(loopGain("driveBonus", false), 0.39);
  for (const song of [
    "originalBonus",
    "prologueBonus",
    "singleBonus",
    "blueBonus",
  ] as const) {
    assert.equal(loopGain(song, true), 0.69);
    assert.equal(loopGain(song, false), 0.69);
  }
});

await test("セリフの音はボーナスの曲で2.5倍、STとチャンスゾーンで1.4倍、アンコールで2.1倍にし、日常・公園・特訓場・STAR MINE・完走は元の大きさのまま", () => {
  for (const mode of [
    "normal",
    "park",
    "training",
    "starMine",
    "finale",
  ] as const)
    assert.equal(speechLift(mode), 1, mode);
  for (const mode of [
    "rehearsal",
    "songDrum",
    "songGuitar",
    "songDuo",
    "session",
    "festival",
    "live",
    "stChance",
  ] as const)
    assert.equal(speechLift(mode), 1.4, mode);
  for (const mode of [
    "judgeIntro",
    "originalBonus",
    "singleBonus",
    "prologueBonus",
    "blueBonus",
    "driveBonus",
  ] as const)
    assert.equal(speechLift(mode), 2.5, mode);
  assert.equal(speechLift("encore"), 2.1);
});

await test("練習・セッション・STの選曲と表示保留を維持し、プロローグとDUAL BONUSは各ボーナスの曲", () => {
  const s = initial();
  const next = () => musicPlan(s).mode;
  // A stored counter never picks the song. Only the painted room does.
  s.boost = 13;
  for (const phase of ["", "first", "second", "miss"] as const) {
    s.boostView = phase;
    assert.equal(next(), "normal");
  }
  s.boostView = "stage";
  assert.equal(next(), "training");
  s.boost = 0;
  assert.equal(next(), "training");
  s.mode = "cz";
  assert.equal(next(), "session");
  s.high = true;
  assert.equal(next(), "session");
  s.scene = beforeSettlement(s);
  s.mode = "bonus";
  s.bonusType = "opening";
  assert.equal(next(), "session");
  delete s.scene;
  assert.equal(next(), "prologueBonus");
  s.mode = "rush";
  assert.equal(next(), "live");
  s.upper = true;
  assert.equal(next(), "live");
  s.phase = "st";
  assert.equal(next(), "encore");
  s.mode = "extra";
  assert.equal(next(), "festival");
  s.mode = "bonus";
  s.bonusType = "blue";
  assert.equal(next(), "blueBonus");
  s.mode = "legend";
  assert.equal(next(), "driveBonus");
  assert.equal(musicPlan(s).bpm, 165);
  s.mode = "bonus";
  s.bonusType = "legend";
  assert.equal(next(), "originalBonus");
});

await test("公園の全ゲームと再読込で68拍の専用曲を表に出し、練習・通常へ戻るレバーで切り替える", () => {
  const park = { track: "normal", mode: "park", bpm: 82 };
  assert.equal(parts.park.beats, 68);
  for (const [r, destination] of [
    [0.18, "rehearsal"],
    [0.98, "normal"],
  ] as const) {
    let s = initial();
    s.liveEnded = true;
    assert.equal(musicPlan(s).mode, "normal");
    assert(start(s, "", () => r));
    for (;;) {
      assert.deepEqual(musicPlan(s), park);
      const before = beforeSettlement(s);
      for (const i of [1, 0, 2]) assert(stop(s, i));
      holdScene(s, before);
      s = readTransfer(writeTransfer(snapshot(s))).s;
      assert.deepEqual(musicPlan(s), park);
      const done = !s.park?.left;
      assert(start(s, "miss", () => 0.98));
      delete s.scene;
      if (done) break;
    }
    assert.equal(musicPlan(s).mode, destination);
  }
});

await test("公園での直撃は当落待ちの途中で復元しても曲を維持する", () => {
  const s = initial();
  s.liveEnded = true;
  assert(start(s, "", () => 0.98));
  for (const i of [0, 1, 2]) assert(stop(s, i));
  assert(start(s, "middleCherry", () => 0.8));
  assert.equal(musicPlan(s).mode, "park");
  const before = beforeSettlement(s);
  for (const i of [0, 1, 2]) assert(stop(s, i));
  holdScene(s, before);
  assert(!s.park && s.pledge);
  const held = readTransfer(writeTransfer(snapshot(s))).s;
  assert.equal(musicPlan(held).mode, "park");
  while (held.pledge) {
    assert(start(held, "bell"));
    delete held.scene;
    assert.equal(musicPlan(held).mode, "normal");
    const shown = beforeSettlement(held);
    for (const i of [0, 1, 2]) assert(stop(held, i));
    holdScene(held, shown);
    assert.equal(musicPlan(held).mode, "normal");
  }
  assert(held.verdict?.won);
  assert(start(held, "bell"));
  delete held.scene;
  assert(held.judge);
});

function finish(s: GameState) {
  assert(s.spin);
  for (const reel of s.spin.nav ?? [0, 1, 2]) assert(stop(s, reel));
}

await test("種類の決まったボーナスは確定画で該当する1曲だけ準備。前の画面では曲もテンポも変えない", (t) => {
  const requests: string[] = [];
  t.mock.method(globalThis, "fetch", (url: string) => {
    requests.push(new URL(url).pathname.split("/").at(-1)!);
    return Promise.resolve(new Response(null, { status: 503 }));
  });
  t.after(clearBonusTrack);
  for (const [flag, archive] of [
    ["legend", "dual-drive.encore"],
    ["at", "bonus-prologue.encore"],
  ] as const) {
    clearBonusTrack();
    requests.length = 0;
    const s = initial();
    assert(start(s, flag, () => 0.98));
    const previous = beforeSettlement(s);
    const plan = musicPlan(s);
    finish(s);
    holdScene(s, previous);
    assert.deepEqual(musicPlan(s), plan, flag);
    prepareFanfare(s);
    assert.equal(requests.length, 0, flag);
    assert(start(s, "miss", () => 0.98));
    assert(s.bonusNotice);
    prepareFanfare(s);
    delete s.scene;
    // Every confirmed card has the same song.
    assert.equal(musicPlan(s).mode, "judgeIntro", flag);
    assert.equal(musicPlan(s).bpm, 144.9801, flag);
    finish(s);
    prepareFanfare(s);
    assert.deepEqual(requests, [archive], flag);
  }
});

await test("プロローグBONUSの確定画でも開演前の曲を流し、復元しても同じ。次のレバーからプロローグの曲", () => {
  let s = initial();
  assert(start(s, "at", () => 0.98));
  finish(s);
  assert(start(s, "miss", () => 0.98));
  for (const reel of [0, 1, 2]) {
    assert.equal(musicPlan(s).mode, "judgeIntro");
    assert(stop(s, reel));
    s = readTransfer(writeTransfer(snapshot(s))).s;
  }
  assert.equal(s.bonusNotice?.kind, "opening");
  assert.equal(musicPlan(s).mode, "judgeIntro");
  assert(start(s, "miss", () => 0.98));
  assert.equal(musicPlan(s).mode, "prologueBonus");
  assert.equal(musicPlan(s).bpm, 145);
});

await test("ボーナスの曲は決定レバーまで未定。確定画では種類によらず開演前の曲、青は上乗せ中だけ専用の曲", (t) => {
  const request = t.mock.method(globalThis, "fetch", () =>
    Promise.resolve(new Response(null, { status: 503 })),
  );
  for (const [roll, expected, bpm] of [
    [0.99, "singleBonus", 120],
    [0.5, "originalBonus", 155],
    [0, "blueBonus", 155],
  ] as const) {
    let s = initial();
    assert(start(s, "judge", () => 0.98));
    finish(s);
    assert(start(s, "miss", () => 0.98));
    prepareFanfare(s);
    assert.equal(musicPlan(s).mode, "judgeIntro");
    finish(s);
    s = readTransfer(writeTransfer(snapshot(s))).s;
    assert.equal(musicPlan(s).mode, "judgeIntro");
    prepareFanfare(s);
    assert(openJudge(s));
    assert.equal(musicPlan(s).mode, "live");
    assert.equal(request.mock.callCount(), 0);
    assert(decideJudge(s, () => roll));
    const track = { track: "bonus", mode: expected, bpm };
    assert.deepEqual(musicPlan(s), track);
    s = readTransfer(writeTransfer(snapshot(s))).s;
    assert.deepEqual(musicPlan(s), track);
    if (expected === "blueBonus") {
      while (!s.amountResult) {
        assert(start(s, "miss", () => 0.98));
        for (const reel of [2, 0, 1]) {
          assert(stop(s, reel));
          s = readTransfer(writeTransfer(snapshot(s))).s;
          assert.deepEqual(musicPlan(s), {
            track: "bonus",
            mode: "starMine",
            bpm: 150,
          });
        }
      }
    }
    assert(start(s, "replay", () => 0.98));
    finish(s);
    assert.deepEqual(musicPlan(s), track);
    assert(start(s, "bell", () => 0.98));
    finish(s);
    assert.deepEqual(musicPlan(s), track);
  }
});

await test("飛行が終わったあとの合計・BET・復元まで専用曲を継続し、払い出しの最初の有効レバーから従来曲", () => {
  let s = initial();
  const card = { mode: "judgeIntro", track: "legend", bpm: 144.9801 };
  const drive = { mode: "driveBonus", track: "legend", bpm: 165 };
  const payout = { mode: "originalBonus", track: "legend", bpm: 155 };
  function turn(
    flag: "legend" | "miss" | "strong" | "cherry",
    expect: typeof drive,
  ) {
    assert(start(s, flag, () => 0.23));
    delete s.scene;
    assert.deepEqual(musicPlan(s), expect);
    const before = beforeSettlement(s);
    finish(s);
    holdScene(s, before);
    assert.deepEqual(musicPlan(s), expect);
  }
  assert(start(s, "legend", () => 0.1));
  finish(s);
  turn("miss", card);
  assert.equal(s.bonusNotice?.kind, "legend");
  finishDriveJudge(s);
  turn("strong", drive);
  assert.equal(s.left, climbGames - 1);
  // The miss after the last game ends the flight.
  for (let i = 0; i < climbGames; i++) turn("miss", drive);
  assert.equal(s.mode, "bonus");
  assert(flightOver(s));
  assert(maxBet(s));
  assert.deepEqual(musicPlan(s), drive);
  s = readTransfer(writeTransfer(snapshot(s))).s;
  assert.deepEqual(musicPlan(s), drive);
  turn("cherry", payout);
  assert.equal(s.legend?.value, 30);
  turn("strong", payout);
  assert.equal(s.legend?.value, 100);
});
