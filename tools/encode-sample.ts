import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

// A local-only authoring step: node tools/encode-sample.ts <in.wav> <out.mp3>
// Long effects are far too large as PCM. The sound keeps its place to the
// sample in Chrome, Firefox and Safari, so no cue needs a new timing.
const frame = 1152;

/** The silence that the encoder says it has added after the sound. */
export function tailPadding(mp3: Uint8Array) {
  const bytes = Buffer.from(mp3.buffer, mp3.byteOffset, mp3.byteLength);
  const tag = ["Info", "Xing"]
    .map((name) => bytes.subarray(0, 4096).indexOf(name))
    .find((at) => at >= 0);
  if (tag === undefined) throw Error("Expected an MP3 with an encoder tag");
  return bytes.readUInt16BE(tag + 142) & 0xfff;
}

export function encodeSample(input: string, output: string) {
  const encode = (silence: number) => {
    execFileSync("ffmpeg", [
      ...["-v", "error", "-y", "-i", input],
      // Leave out the production notes of the purchased recordings.
      ...["-map", "0:a", "-map_metadata", "-1", "-id3v2_version", "0"],
      ...(silence ? ["-af", "apad=pad_len=" + silence] : []),
      ...["-c:a", "libmp3lame", "-b:a", "192k", output],
    ]);
    return tailPadding(readFileSync(output));
  };
  // WebKit can cut a frame off the beginning when more than one frame of padding
  // follows the sound. A few milliseconds of silence use up the excess.
  const excess = encode(0) - frame;
  if (excess > 0 && encode(excess) > frame)
    throw Error("The padding is still longer than a frame: " + input);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [input, output] = process.argv.slice(2);
  if (!input || !output)
    throw Error("使い方: node tools/encode-sample.ts <入力.wav> <出力.mp3>");
  encodeSample(input, output);
}
