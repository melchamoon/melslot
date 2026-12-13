import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { deflateSync } from "node:zlib";
import { cues, type Cue, bankVersion, prefixSize } from "../src/sample-bank.ts";

// A local-only authoring step. CI and Vercel use the existing game bank.
const directory = process.argv[2] || "assets/source/se";
const inputs: Record<Cue, [string, number, number?]> = {
  freeze: ["freeze01_1.wav", 21],
  reveal: ["sakibare_01.wav", 18],
  power: ["power.mp3", 29],
  dialogue: ["get.mp3", 12],
  result: ["j_22.mp3", 21],
  session: ["power_up2.mp3", 16],
  // Measured in LUFS before gain: -9.4, +2.1, -0.4 and -0.2.
  reelStop: ["PSV09_003_停止音.wav", 18, 2],
  jackpot: ["PSV09_006_大当り.wav", 14, 10],
  rise: ["PSV09_008_図柄昇格.wav", 12, 4],
  stEntry: ["PSV09_009_ST.wav", 13, 7],
  // Before gain: -15.4, -12.1, -19.3, -15.8, -14.6, -9.4 LUFS. Leave
  // headroom for a simultaneous reel strike and practice upgrade.
  bell: ["titlecall.mp3", 22],
  melon: ["get_5.mp3", 17],
  cherry: ["start_game.mp3", 30],
  skillUp: ["get_3.mp3", 20],
  fullCombo: ["get_4.mp3", 21],
  excellent: ["hanatsu (1).mp3", 14],
};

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
    format.readUInt16LE(10) !== 2 ||
    format.readUInt32LE(12) !== 44100 ||
    format.readUInt16LE(22) !== 16 ||
    data?.length !== seconds * 44100 * 4 + 8
  )
    throw Error("Expected stereo 44.1 kHz 16-bit PCM WAV of " + seconds + "s");
  const wav = Buffer.concat([source.subarray(0, 12), format, data]);
  wav.writeUInt32LE(wav.length - 8, 4);
  return wav;
}

export function packSamples(read: (name: string) => Buffer) {
  const [stopName, stopLevel, stopSeconds] = inputs.reelStop;
  const pcm = pcmWave(read(stopName), stopSeconds ?? 2).subarray(44);
  let end = pcm.length;
  while (end && pcm.readUInt32LE(end - 4) === 0) end -= 4;
  if (!end) throw Error("Empty strike");
  const prefix = Buffer.alloc(prefixSize);
  prefix.writeUInt32BE(bankVersion);
  prefix.writeUInt8(stopLevel, 4);
  prefix.writeUInt32BE(end, 5);
  const parts = cues.flatMap((key) => {
    if (key === "reelStop") return [];
    const [name, level, seconds] = inputs[key];
    const source = read(name);
    const clip = seconds ? pcmWave(source, seconds) : source;
    const header = Buffer.alloc(5);
    header.writeUInt8(level, 0);
    header.writeUInt32BE(clip.length, 1);
    return [header, clip];
  });
  return Buffer.concat([
    prefix,
    pcm.subarray(0, end),
    deflateSync(Buffer.concat(parts), { level: 9 }),
  ]);
}
if (import.meta.main)
  writeFileSync(
    "assets/cabinet.sfx",
    packSamples((name) => readFileSync(resolve(directory, name))),
  );
