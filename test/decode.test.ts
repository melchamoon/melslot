import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  bonusTracks,
  isBonusMusic,
  readBonusRecording,
} from "../src/bonus-track.ts";
import { cut, decode } from "../src/decode.ts";
import { partNames, readScore } from "../src/zone-score.ts";

const asset = async (name: string) =>
  Uint8Array.from(await readFile(new URL("../" + name, import.meta.url)));

/** Pieces have to follow each other without a gap and without an overlap. */
function follow(bytes: Uint8Array, rate: number) {
  const parts = cut(bytes, rate);
  assert(parts);
  let at = parts.pieces[0].at;
  assert(at <= 0);
  for (const [i, piece] of parts.pieces.entries()) {
    assert.equal(piece.at, at);
    assert.equal(piece.lead > 0, i > 0);
    assert(piece.frames <= 6 * rate);
    at += piece.frames;
  }
  assert(at >= parts.length);
  return parts;
}

const frameBytes = Math.floor((144000 * 192) / 44100);
function mpeg(count: number) {
  return Array.from({ length: count }, (_, i) => {
    const frame = new Uint8Array(frameBytes).fill(i % 251);
    frame.set([0xff, 0xfb, 0xb0, 0x44]);
    return frame;
  });
}
const join = (parts: Uint8Array[]) => Uint8Array.from(Buffer.concat(parts));

await test("MP3は先頭のタグを除き、直前の8フレームを助走に付けて約4秒ずつに切る", () => {
  const tag = new Uint8Array(10 + 130);
  tag.set([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 1, 2]);
  const { length, pieces } = follow(join([tag, ...mpeg(400)]), 44100);
  assert.equal(length, 400 * 1152);
  assert.deepEqual(
    pieces.map(({ lead }) => lead),
    [0, 8 * 1152, 8 * 1152],
  );
  for (const { data, lead, frames } of pieces.slice(0, -1))
    assert.equal(
      data.byteLength,
      ((lead + frames) / 1152 + 1) * frameBytes,
      "one more frame for the resampler",
    );
  const second = new Uint8Array(pieces[1].data);
  assert.equal(second[4], pieces[1].at / 1152 - 8);
});

await test("曲の長さを書いたフレームは音に数えず、前後の余白を取り除く", () => {
  const [info] = mpeg(1);
  info.fill(0, 4);
  info.set(new TextEncoder().encode("Info"), 36);
  // A delay of 576 frames and a padding of 1374.
  info.set([0x24, 0x05, 0x5e], 36 + 141);
  const { length, pieces } = follow(join([info, ...mpeg(300)]), 44100);
  assert.equal(length, 300 * 1152 - 576 - 1374);
  assert.equal(pieces[0].at, -(576 + 529));
});

await test("変換する周波数では、両方のフレームが同じ時刻にそろう所だけで切る", () => {
  const { pieces } = follow(join(mpeg(1000)), 48000);
  assert(pieces.length > 2);
  for (const { at, lead } of pieces) {
    assert.equal(at % 61440, 0);
    assert.equal(lead % 61440, 0);
  }
});

await test("知らない形式や途中で切れた曲は切らない", () => {
  const frames = mpeg(300);
  const whole = join(frames);
  assert.equal(cut(whole.subarray(0, -1), 44100), undefined);
  frames[40][3] = 0xc4;
  assert.equal(cut(join(frames), 44100), undefined);
  assert.equal(cut(new TextEncoder().encode("RIFF1234WAVE"), 44100), undefined);
  assert.equal(cut(new TextEncoder().encode("OggS"), 44100), undefined);
});

await test("ボーナスの5曲と遊技用の8曲は、どれも継ぎ目なく切れる", async () => {
  for (const mode of Object.keys(bonusTracks).filter(isBonusMusic)) {
    const { archive, duration } = bonusTracks[mode];
    const packed = await asset("assets/" + archive);
    const bytes = new Uint8Array(await readBonusRecording(packed.buffer, mode));
    const { length } = follow(bytes, 44100);
    assert(Math.abs(length / 44100 - duration) < 0.001);
  }
  const score = await readScore((await asset("assets/stage.score")).buffer);
  for (const part of partNames) {
    const { encoded, frames } = score.get(part)!;
    const { length, pieces } = follow(encoded, 44100);
    assert(length > frames + 4410);
    for (const { data } of pieces)
      assert.equal(Buffer.from(data, 28, 8).toString(), "OpusHead");
  }
});

await test("ほかのブラウザーでは全体を1回でデコードし、頼まれた範囲だけを返す", async (t) => {
  const make = (data: Float32Array) => ({
    numberOfChannels: 1,
    sampleRate: 44100,
    length: data.length,
    getChannelData: () => data,
    copyFromChannel: (to: Float32Array, _: number, from: number) =>
      to.set(data.subarray(from, from + to.length)),
  });
  let calls = 0;
  class Decoder {
    sampleRate = 44100;
    decodeAudioData() {
      calls++;
      return Promise.resolve(
        make(Float32Array.from({ length: 100 }, (_, i) => i)),
      );
    }
    createBuffer(_: number, length: number) {
      return make(new Float32Array(length));
    }
  }
  Object.assign(globalThis, { OfflineAudioContext: Decoder });
  t.after(() => Reflect.deleteProperty(globalThis, "OfflineAudioContext"));
  const context = new OfflineAudioContext(2, 1, 44100);
  const bytes = join(mpeg(300));
  const part = await decode(context, bytes, { first: 10, frames: 5 });
  assert.deepEqual([...part.getChannelData(0)], [10, 11, 12, 13, 14]);
  assert.equal((await decode(context, bytes)).length, 100);
  assert.equal(calls, 2);
});
