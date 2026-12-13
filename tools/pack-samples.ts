import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { deflateSync } from "node:zlib";
import { cues, type Cue } from "../src/sample-bank.ts";

// A local-only authoring step. CI and Vercel use the existing game bank.
const directory = process.argv[2] || "assets/source/se";
const inputs: Record<Cue, [string, number]> = {
  freeze: ["freeze01_1.wav", 21],
  reveal: ["sakibare_01.wav", 18],
  power: ["power.mp3", 29],
  dialogue: ["get.mp3", 12],
  notice: ["j_24.mp3", 21],
  result: ["j_22.mp3", 21],
  session: ["power_up2.mp3", 16],
};
const parts = cues.flatMap((key) => {
  const [name, level] = inputs[key];
  const clip = readFileSync(resolve(directory, name));
  const header = Buffer.alloc(5);
  header.writeUInt8(level, 0);
  header.writeUInt32BE(clip.length, 1);
  return [header, clip];
});
writeFileSync(
  "assets/cabinet.sfx",
  deflateSync(Buffer.concat(parts), { level: 9 }),
);
