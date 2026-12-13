import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { isFileServingAllowed, resolveConfig } from "vite";
import { cues, readBank, sessionOffset } from "../src/sample-bank.ts";

const packed = await readFile(
  new URL("../assets/cabinet.sfx", import.meta.url),
);
const bytes = Uint8Array.from(packed).buffer;
const checksums = {
  freeze: "51965bf163520d8c0ff1a9ff39113338491305ea8351a1868b6a71d2e727eabc",
  reveal: "71981adcb934a01d57fc6c5d28342747997ba38a922cea0753135f6a3c828939",
  power: "eb41ad78df16e50eb4335a3943532c7f410ee3777e2494654f09c2c4ced95b78",
  session: "2c3b50169701f8d96b9400240be19e3b95afe478cfb520a920c86bb3f2c20b93",
  notice: "1dcbe5b29685c8389ef004028bb99fe9e6717f7a3d7c89b21369631bffb7a610",
  result: "51dd397f0514301ec73842d4ce7b7b3278c803849fe02936455b632ef874aa22",
  dialogue: "1feb4b700b90bf1fd34259ee55d6d403d8ebddff4a6ee467442e18106ce9c805",
};

await test("組み込んだ7音の原音・割り当てを保持し、セリフは最も小さく再生", async () => {
  const bank = await readBank(bytes, (data) =>
    Promise.resolve(
      createHash("sha256").update(new Uint8Array(data)).digest("hex"),
    ),
  );
  assert.equal(bank.size, cues.length);
  for (const key of cues) {
    const entry = bank.get(key)!;
    assert.equal(entry.buffer, checksums[key]);
    assert.ok(entry.level > 0 && entry.level <= 0.3);
    if (key !== "dialogue")
      assert.ok(entry.level > bank.get("dialogue")!.level);
  }
});

await test("一部の音源を再生できなくても他の効果音は使える", async () => {
  const bank = await readBank(bytes, (data) => {
    if (new DataView(data).getUint32(0) !== 0x52494646)
      throw new Error("MP3 unsupported");
    return Promise.resolve(data.byteLength);
  });
  assert.deepEqual([...bank.keys()], ["freeze", "reveal"]);
});

await test("開発サーバーでは原本を非公開にし、Vite 標準の保護も残す", async () => {
  const config = await resolveConfig({ envDir: false }, "serve");
  const allowed = (path: string) => isFileServingAllowed(config, resolve(path));
  assert.equal(allowed("src/audio.ts"), true);
  for (const file of [
    ".env",
    ".env.local",
    ".git/config",
    ".npmrc",
    "secret.key",
    "assets/source/se/freeze01_1.wav",
    "assets/source/se/get.mp3",
    "assets/source/se/j_22.mp3",
    "assets/source/se/j_24.mp3",
    "assets/source/se/power_up2.mp3",
    "assets/source/bgm/最高のスリルを抱きしめて.mp3",
    "assets/source/bgm/loop_160.wav",
    "assets/source/bgm/Loop_TAZ_01.wav",
    "assets/source/notes.txt",
  ]) {
    assert.equal(allowed(file), false, file);
  }
});

await test("セッション目は左右の早い方の明瞭な音から1msだけ戻す。無音・冒頭音は切らない", () => {
  const left = new Float32Array(6000),
    right = new Float32Array(6000);
  const audio = {
    sampleRate: 44100,
    numberOfChannels: 2,
    getChannelData: (ch: number) => (ch === 0 ? left : right),
  };
  assert.equal(sessionOffset(audio), 0);
  left[5] = 0.01;
  left[1450] = 0.6;
  right[1100] = -0.08;
  assert.equal(sessionOffset(audio), 1100 / 44100 - 0.001);
  left[0] = 0.9;
  assert.equal(sessionOffset(audio), 0);
});
