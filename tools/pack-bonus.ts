// Owner-only preparation. Rebuilding the game uses just the packed files.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { bonusInputs } from "./sound-inputs.ts";
import { deflateSync } from "node:zlib";
import {
  bonusHeader,
  bonusRate,
  bonusTracks,
  bonusVersion,
  isBonusMusic,
  readBonusRecording,
} from "../src/bonus-track.ts";

const dir = process.argv[2] ?? "assets/source/bgm";
const albums = new Map<string, Buffer>();
for (const mode of Object.keys(bonusTracks).filter(isBonusMusic)) {
  const song = readFileSync(join(dir, bonusInputs[mode]));
  const track = bonusTracks[mode];
  const title = Buffer.from(track.title);
  const header = Buffer.alloc(bonusHeader);
  header.writeUInt32BE(bonusVersion, 0);
  header.writeUInt16BE(title.length, 4);
  header.writeUInt16BE(track.bpm, 6);
  header.writeUInt32BE(bonusRate, 8);
  header.writeUInt32BE(song.length, 12);
  const album = deflateSync(Buffer.concat([header, title, song]));
  const restored = await readBonusRecording(
    Uint8Array.from(album).buffer,
    mode,
  );
  if (!song.equals(Buffer.from(restored)))
    throw Error("bonus archive mismatch");
  albums.set(join("assets", track.archive), album);
}
// Finish checking every input before changing any of the published files.
for (const [name, album] of albums) {
  writeFileSync(name, album);
  console.log(name, album.length, "bytes");
}
