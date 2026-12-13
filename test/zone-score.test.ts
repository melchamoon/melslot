import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { initial } from "../src/engine/game.ts";
import { musicPlan } from "../src/zone-music.ts";
import { beforeSettlement } from "../src/scene-view.ts";
import { partNames, parts, readScore } from "../src/zone-score.ts";

await test("遊技用の4曲は元のフレーム数でループし、曲と譜面を一つのパックから復元する", async () => {
  const file = await readFile(
    new URL("../assets/stage.score", import.meta.url),
  );
  assert(!file.includes("RIFF"));
  assert(!file.includes("OpusHead"));
  const scores = await readScore(Uint8Array.from(file).buffer);
  assert.deepEqual([...scores.keys()], partNames);
  assert.deepEqual(
    [...scores.values()].map((entry) => entry.frames),
    [1451521, 1881600, 1638814, 2716750],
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

await test("前兆・CZ・ATを分け、プロローグと全ボーナスは原曲。前の画面では曲変更なし", () => {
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
