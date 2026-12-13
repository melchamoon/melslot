// Run only when the owner replaces the bonus song. Keep the supplied MP3
// byte-for-byte: no second lossy encode, playback trimming or downmix.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { bonusInput } from "./sound-inputs.ts";
import { deflateSync } from "node:zlib";
import {
  bonusBpm,
  bonusHeader,
  bonusRate,
  bonusTitle,
  bonusVersion,
  readBonusRecording,
} from "../src/bonus-track.ts";

const dir = process.argv[2] ?? "assets/source/bgm";
const song = readFileSync(join(dir, bonusInput));
const title = Buffer.from(bonusTitle);
const header = Buffer.alloc(bonusHeader);
header.writeUInt32BE(bonusVersion, 0);
header.writeUInt16BE(title.length, 4);
header.writeUInt16BE(bonusBpm, 6);
header.writeUInt32BE(bonusRate, 8);
header.writeUInt32BE(song.length, 12);
const album = deflateSync(Buffer.concat([header, title, song]));
const restored = await readBonusRecording(Uint8Array.from(album).buffer);
if (!song.equals(Buffer.from(restored))) throw Error("bonus archive mismatch");
writeFileSync("assets/bonus.encore", album);
console.log("assets/bonus.encore", album.length, "bytes");
