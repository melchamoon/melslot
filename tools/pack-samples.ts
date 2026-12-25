import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { deflateSync } from "node:zlib";
import {
  banks,
  type Cue,
  packedCues,
  bankVersion,
  bankHeaderBytes,
  prefixSize,
  sampleRecord,
  strikePcm,
  strikeFrameBytes,
} from "../src/sample-bank.ts";

import { sampleInputs as inputs } from "./sound-inputs.ts";

// A local-only authoring step. CI and Vercel use the existing game bank.
const directory = process.argv[2] || "assets/source/se";

// The purchased cues contain production metadata (iXML, JUNK). Retain only
// their original PCM format and samples, including the timing of the tails.
function pcmWave(source: Buffer, seconds: number) {
  const parts = new Map<string, Buffer>();
  for (let at = 12; at + 8 <= source.length;) {
    const id = source.toString("ascii", at, at + 4);
    const size = source.readUInt32LE(at + 4);
    const end = at + 8 + size;
    if (end > source.length) throw Error("Incomplete WAV");
    parts.set(id, source.subarray(at, end));
    at = end + (size % 2);
  }
  const format = parts.get("fmt ");
  const data = parts.get("data");
  if (
    source.toString("ascii", 0, 4) !== "RIFF" ||
    source.toString("ascii", 8, 12) !== "WAVE" ||
    format?.length !== 24 ||
    format.readUInt16LE(8) !== 1 ||
    format.readUInt16LE(10) !== strikePcm.channels ||
    format.readUInt32LE(12) !== strikePcm.rate ||
    format.readUInt16LE(22) !== strikePcm.bytesPerSample * 8 ||
    data?.length !== seconds * strikePcm.rate * strikeFrameBytes + 8
  )
    throw Error("Expected stereo 44.1 kHz 16-bit PCM WAV of " + seconds + "s");
  const wav = Buffer.concat([source.subarray(0, 12), format, data]);
  wav.writeUInt32LE(wav.length - 8, 4);
  return wav;
}

function strikeOf(source: Buffer) {
  const pcm = pcmWave(source, strikePcm.seconds).subarray(44);
  let end = pcm.length;
  while (end && pcm.readUInt32LE(end - strikeFrameBytes) === 0)
    end -= strikeFrameBytes;
  if (!end) throw Error("Empty strike");
  return pcm.subarray(0, end);
}

/** Packs some of the cues. The places of the others stay empty. */
export function packSamples(
  read: (name: string) => Buffer,
  keys: readonly Cue[],
) {
  const [stopName, stopLevel] = inputs.reelStop;
  const strike = keys.includes("reelStop")
    ? strikeOf(read(stopName))
    : Buffer.alloc(0);
  const prefix = Buffer.alloc(prefixSize);
  prefix.writeUInt32BE(bankVersion);
  prefix.writeUInt8(stopLevel, bankHeaderBytes + sampleRecord.level);
  prefix.writeUInt32BE(strike.length, bankHeaderBytes + sampleRecord.size);
  const parts = packedCues.flatMap((key) => {
    if (key === "reelStop") return [];
    if (key === null || !keys.includes(key))
      return [Buffer.alloc(sampleRecord.bytes)];
    const [name, level] = inputs[key];
    const clip = read(name);
    if (clip.toString("ascii", 0, 4) === "RIFF")
      throw Error("Encode it first with tools/encode-sample.ts: " + name);
    const header = Buffer.alloc(sampleRecord.bytes);
    header.writeUInt8(level, sampleRecord.level);
    header.writeUInt32BE(clip.length, sampleRecord.size);
    return [header, clip];
  });
  return Buffer.concat([
    prefix,
    strike,
    deflateSync(Buffer.concat(parts), { level: 9 }),
  ]);
}
if (import.meta.main)
  for (const [file, keys] of Object.entries(banks))
    writeFileSync(
      "assets/" + file,
      packSamples((name) => readFileSync(resolve(directory, name)), keys),
    );
