import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { initial, start, stop } from "../src/engine/game.ts";
import { loopGain, musicPlan } from "../src/zone-music.ts";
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
  assert.equal(loopGain("originalBonus", true), 0.69);
});

await test("練習・セッション・STを分け、プロローグと全ボーナスは原曲。前の画面では曲変更なし", () => {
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
  assert.equal(next(), "originalBonus");
  s.mode = "legend";
  assert.equal(next(), "originalBonus");
  assert.equal(musicPlan(s).bpm, 155);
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
