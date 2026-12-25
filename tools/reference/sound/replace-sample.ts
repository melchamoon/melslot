// 効果音パックの一部の音だけを差し替える。ほかの音の原本がなくても作れる。
// 使い方: node tools/reference/sound/replace-sample.ts <出力先> <素材名>=<ファイル>...
// 素材名と再生音量は tools/sound-inputs.ts のものを使う。
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { packSamples } from "../../pack-samples.ts";
import { readBanks } from "../../read-banks.ts";
import { sampleInputs } from "../../sound-inputs.ts";
import {
  banks,
  cues,
  strikeFrameBytes,
  strikePcm,
} from "../../../src/sample-bank.ts";

const [output, ...pairs] = process.argv.slice(2);
if (!output || !pairs.length)
  throw Error("使い方: replace-sample.ts <出力先> <素材名>=<ファイル>...");
const swaps = new Map(
  pairs.map((pair) => {
    const at = pair.indexOf("=");
    return [pair.slice(0, at), readFileSync(pair.slice(at + 1))] as const;
  }),
);
const keys = new Map(cues.map((key) => [sampleInputs[key][0], key]));
for (const name of swaps.keys())
  if (!keys.has(name)) throw Error("sound-inputs.ts にない素材名です: " + name);

// パックの停止音は末尾の無音を省いた PCM なので、元の長さの WAV に戻す。
function strikeWave(strike: Buffer) {
  const size = strikePcm.seconds * strikePcm.rate * strikeFrameBytes;
  const wav = Buffer.alloc(44 + size);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + size, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(strikePcm.channels, 22);
  wav.writeUInt32LE(strikePcm.rate, 24);
  wav.writeUInt32LE(strikePcm.rate * strikeFrameBytes, 28);
  wav.writeUInt16LE(strikeFrameBytes, 32);
  wav.writeUInt16LE(strikePcm.bytesPerSample * 8, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(size, 40);
  strike.copy(wav, 44);
  return wav;
}

const before = await readBanks<Buffer>(
  (clip) => Promise.resolve(Buffer.from(clip)),
  (pcm) => Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength),
);
const read = (name: string) => {
  const swap = swaps.get(name);
  if (swap) return swap;
  const key = keys.get(name);
  const sample = key && before.get(key);
  if (!sample) throw Error("今のパックにない音です: " + name);
  return key === "reelStop" ? strikeWave(sample.buffer) : sample.buffer;
};
for (const key of cues) {
  const old = before.get(key);
  const [name, percent] = sampleInputs[key];
  if (swaps.has(name) || old?.level !== percent / 100)
    console.log("変更:", key, old?.level, "→", percent / 100);
}
for (const [file, group] of Object.entries(banks))
  writeFileSync(join(output, file), packSamples(read, group));
