import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import { loopGain, musicPlan, prepareFanfare } from "../src/zone-music.ts";
import { clearBonusTrack } from "../src/bonus-track.ts";
import type { GameState } from "../src/engine/types.ts";
import { decideJudge } from "../src/engine/live-judge.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { trackNames } from "../src/tracks.ts";
import { snapshot } from "./support.ts";
import { beforeSettlement, holdScene } from "../src/scene-view.ts";
import { partNames, parts, readScore } from "../src/zone-score.ts";

await test("遊技用の5曲は元のフレーム数でループし、曲と譜面を一つのパックから復元する", async () => {
  const file = await readFile(
    new URL("../assets/stage.score", import.meta.url),
  );
  assert(!file.includes("RIFF"));
  assert(!file.includes("OpusHead"));
  const scores = await readScore(Uint8Array.from(file).buffer);
  assert.deepEqual([...scores.keys()], partNames);
  assert.deepEqual(
    [...scores.values()].map((entry) => entry.frames),
    [1451521, 1881600, 1638814, 2716750, 2194245],
  );
  for (const part of partNames) {
    const { encoded } = scores.get(part)!;
    assert(!file.includes(Buffer.from(encoded)));
    assert.equal(new TextDecoder().decode(encoded.subarray(0, 4)), "OggS");
    assert(parts[part].gain > 0 && parts[part].gain <= 0.85);
  }
  await assert.rejects(
    readScore(Uint8Array.from(file.subarray(0, 100)).buffer),
  );
});

await test("町と楽屋、夜の公園の遊技曲だけを8割にする。試聴・課題曲・他のゾーンは既定音量", () => {
  const s = initial();
  assert.equal(loopGain(musicPlan(s).mode, true), 0.8);
  s.boost = 17;
  s.boostView = "stage";
  assert.equal(loopGain(musicPlan(s).mode, true), 0.8);
  assert.equal(parts.park.gain, 0.85);
  assert.equal(loopGain("park", true), 0.68);
  for (const id of trackNames) {
    assert.equal(loopGain(id, false), 1);
    if (id !== "normal") assert.equal(loopGain(id, true), 1);
  }
  for (const id of partNames) {
    assert.equal(loopGain(id, false), parts[id].gain);
    if (id !== "park") assert.equal(loopGain(id, true), parts[id].gain);
  }
  assert.equal(loopGain("driveBonus", true), 0.39);
  assert.equal(loopGain("driveBonus", false), 0.39);
  for (const song of ["originalBonus", "singleBonus", "blueBonus"] as const) {
    assert.equal(loopGain(song, true), 0.69);
    assert.equal(loopGain(song, false), 0.69);
  }
});

await test("練習・セッション・STの選曲と表示保留を維持し、プロローグとDUAL BONUSは従来曲", () => {
  const s = initial();
  const next = () => musicPlan(s).mode;
  s.boost = 13;
  assert.equal(next(), "normal");
  s.mode = "cz";
  assert.equal(next(), "session");
  s.high = true;
  assert.equal(next(), "session");
  s.scene = beforeSettlement(s);
  s.mode = "bonus";
  s.bonusType = "opening";
  assert.equal(next(), "session");
  delete s.scene;
  assert.equal(next(), "originalBonus");
  s.mode = "rush";
  assert.equal(next(), "live");
  s.upper = true;
  assert.equal(next(), "live");
  s.setlist = "upper";
  assert.equal(next(), "upper");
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
  assert(start(s, "", () => 0.98));
  for (const i of [0, 1, 2]) assert(stop(s, i));
  assert(start(s, "middleCherry", () => 0.8));
  assert.equal(musicPlan(s).mode, "park");
  const before = beforeSettlement(s);
  for (const i of [0, 1, 2]) assert(stop(s, i));
  holdScene(s, before);
  assert(!s.park && s.verdict?.won);
  const held = readTransfer(writeTransfer(snapshot(s))).s;
  assert.equal(musicPlan(held).mode, "park");
  assert(start(held, "bell"));
  delete held.scene;
  assert.equal(musicPlan(held).mode, "originalBonus");
});

function finish(s: GameState) {
  assert(s.spin);
  for (const reel of s.spin.nav ?? [0, 1, 2]) assert(stop(s, reel));
}

await test("直行ボーナスは確定画で該当する1曲だけ準備。前の画面では曲もテンポも変えない", (t) => {
  const requests: string[] = [];
  t.mock.method(globalThis, "fetch", (url: string) => {
    requests.push(new URL(url).pathname.split("/").at(-1)!);
    return Promise.resolve(new Response(null, { status: 503 }));
  });
  t.after(clearBonusTrack);
  for (const [flag, expected, bpm, archive] of [
    ["bonus", "singleBonus", 120, "bonus-single.encore"],
    ["blue", "blueBonus", 155, "bonus-blue.encore"],
    ["double", "originalBonus", 155, "bonus.encore"],
    ["legend", "driveBonus", 165, "dual-drive.encore"],
    ["episode", "originalBonus", 155, "bonus.encore"],
    ["countdown", "originalBonus", 155, "bonus.encore"],
    ["premium", "originalBonus", 155, "bonus.encore"],
    ["at", "originalBonus", 155, "bonus.encore"],
  ] as const) {
    clearBonusTrack();
    requests.length = 0;
    const s = initial();
    s.setlist = "upper";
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
    assert.equal(musicPlan(s).mode, expected, flag);
    assert.equal(musicPlan(s).bpm, bpm, flag);
    finish(s);
    prepareFanfare(s);
    assert.deepEqual(requests, [archive], flag);
  }
});

await test("LIVE JUDGEは決定レバーまで曲未定。青は上乗せから払い出しまで同じ曲", (t) => {
  const request = t.mock.method(globalThis, "fetch", () =>
    Promise.resolve(new Response(null, { status: 503 })),
  );
  for (const [roll, expected, bpm] of [
    [0.99, "singleBonus", 120],
    [0.5, "originalBonus", 155],
    [0, "blueBonus", 155],
  ] as const) {
    let s = initial();
    s.setlist = "rush";
    assert(start(s, "judge", () => 0.98));
    finish(s);
    for (const step of ["win", "live"] as const) {
      assert(start(s, "miss", () => 0.98));
      assert.equal(s.judge?.step, step);
      prepareFanfare(s);
      assert.equal(musicPlan(s).mode, "rush");
      finish(s);
      s = readTransfer(writeTransfer(snapshot(s))).s;
      assert.equal(musicPlan(s).mode, "rush");
      prepareFanfare(s);
    }
    assert.equal(request.mock.callCount(), 0);
    assert.equal(s.judge?.step, "ready");
    assert(decideJudge(s, () => roll));
    const track = { track: "bonus", mode: expected, bpm };
    assert.deepEqual(musicPlan(s), track);
    s = readTransfer(writeTransfer(snapshot(s))).s;
    assert.deepEqual(musicPlan(s), track);
    s.setlist = "upper";
    if (expected === "blueBonus") {
      for (const prior of [0, 200, 400]) {
        assert(start(s, "miss", () => 0.98));
        assert.equal(s.amount?.value, prior + 50);
        for (const reel of [2, 0, 1]) {
          assert(stop(s, reel));
          s = readTransfer(writeTransfer(snapshot(s))).s;
          assert.deepEqual(musicPlan(s), track);
        }
      }
      assert.equal(s.amountResult?.value, 600);
    }
    assert(start(s, "replay", () => 0.98));
    finish(s);
    assert.deepEqual(musicPlan(s), track);
    assert(start(s, "bell", () => 0.98));
    finish(s);
    assert.deepEqual(musicPlan(s), track);
  }
});

await test("7灯目の合計・BET・復元まで専用曲を継続し、払い出しの最初の有効レバーから従来曲", () => {
  let s = initial();
  s.setlist = "upper";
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
  turn("miss", drive);
  assert.equal(s.bonusNotice?.kind, "legend");
  turn("strong", drive);
  assert.equal(s.left, 7);
  for (let i = 0; i < 7; i++) turn("miss", drive);
  assert.equal(s.mode, "bonus");
  assert.equal(s.scene?.mode, "legend");
  assert(maxBet(s));
  assert.deepEqual(musicPlan(s), drive);
  s = readTransfer(writeTransfer(snapshot(s))).s;
  assert.deepEqual(musicPlan(s), drive);
  turn("cherry", payout);
  assert.equal(s.legend?.value, 30);
  turn("strong", payout);
  assert.equal(s.legend?.value, 100);
});
