import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import {
  padding,
  partNames,
  parts,
  readScore,
  scoreRate,
} from "../src/zone-score.ts";

// Only for updating the embedded soundtrack. Production and CI never need
// ffmpeg or the original WAVs. No song or intermediate file is written out.
const inputs = {
  rehearsal: "loop_160.wav",
  session: "Loop_TAZ_04.wav",
  festival: "loop_158_loop.wav",
  live: "Loop_TAZ_01.wav",
  park: "loop164.wav",
};
const pcm = ["-f", "s16le", "-ar", String(scoreRate), "-ac", "2"];
function render(args: string[], input?: Buffer) {
  return execFileSync(
    "ffmpeg",
    ["-nostdin", "-loglevel", "error", ...args, "pipe:1"],
    {
      maxBuffer: 32 * 1024 * 1024,
      input,
    },
  );
}

const dir = process.argv[2] ?? "assets/source/bgm";
const sections = [Buffer.from("MSS1")];
for (const part of partNames) {
  const { beats, gain } = parts[part];
  const raw = render([
    "-i",
    join(dir, inputs[part]),
    "-map_metadata",
    "-1",
    ...pcm,
  ]);
  // Circular padding keeps codec priming and resampling transients outside
  // the intended loop. After decode we keep exactly the original frame count.
  const edge = 4 * scoreRate * padding;
  const padded = Buffer.concat([
    raw.subarray(-edge),
    raw,
    raw.subarray(0, edge),
  ]);
  const payload = render(
    [
      ...pcm,
      "-i",
      "pipe:0",
      "-map_metadata",
      "-1",
      "-c:a",
      "libopus",
      "-b:a",
      "224k",
      "-compression_level",
      "10",
      "-fflags",
      "+bitexact",
      "-flags:a",
      "+bitexact",
      "-f",
      "ogg",
    ],
    padded,
  );
  const index = Buffer.alloc(12);
  index.writeUInt32BE(raw.length / 4);
  index.writeUInt32BE(payload.length, 4);
  index.writeUInt16BE(beats, 8);
  index.writeUInt16BE(Math.round(1000 * gain), 10);
  sections.push(index, payload);
}
const file = deflateSync(Buffer.concat(sections));
await readScore(Uint8Array.from(file).buffer);
writeFileSync("assets/stage.score", file);
