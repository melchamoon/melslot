// One performance combines a zone, its beat grid, the full stereo loop and
// a playback gain. The original scores remain available in the music room.
export const parts = {
  rehearsal: { beats: 96, bpm: 175, gain: 0.74 },
  session: { beats: 128, bpm: 180, gain: 0.82 },
  festival: { beats: 96, bpm: 155, gain: 0.68 },
  live: { beats: 192, bpm: 187, gain: 0.76 },
  park: { beats: 68, bpm: 82, gain: 0.85 },
  encore: { beats: 64, bpm: 178, gain: 0.48 },
  stChance: { beats: 64, bpm: 164, gain: 1 },
} as const;
export type Part = keyof typeof parts;
export const partNames = Object.keys(parts).filter(isPart);
export const scoreRate = 44100;
export const padding = 0.1;

export function isPart(mode: string): mode is Part {
  return Object.hasOwn(parts, mode);
}

interface Section {
  frames: number;
  encoded: Uint8Array<ArrayBuffer>;
}

export async function readScore(data: ArrayBuffer) {
  const inflated = new Blob([data])
    .stream()
    .pipeThrough(new DecompressionStream("deflate"));
  const file = await new Response(inflated).arrayBuffer();
  const view = new DataView(file);
  if (view.getUint32(0) !== 0x4d535331) throw Error("score version");
  const score = new Map<Part, Section>();
  let offset = 4;
  for (const part of partNames) {
    const frames = view.getUint32(offset);
    const size = view.getUint32(offset + 4);
    const { beats, bpm, gain } = parts[part];
    const duration = frames / scoreRate;
    if (
      Math.abs(duration - (60 * beats) / bpm) > 0.002 ||
      view.getUint16(offset + 8) !== beats ||
      view.getUint16(offset + 10) !== Math.round(1000 * gain) ||
      !size
    )
      throw Error("score index");
    offset += 12;
    score.set(part, { frames, encoded: new Uint8Array(file, offset, size) });
    offset += size;
  }
  if (offset !== file.byteLength) throw Error("score length");
  return score;
}

// The first and last samples of a supplied WAV need not be adjacent in level.
// Join the two ends over 1 ms without losing a frame or moving the downbeat.
export function softenSeam(channel: Float32Array, rate: number) {
  const last = channel.length - 1;
  const n = Math.min(Math.round(rate * 0.001), Math.floor(channel.length / 2));
  const mid = (channel[last] + channel[0]) / 2;
  for (let i = 0; i < n; i++) {
    const mix = 0.5 + 0.5 * Math.cos((Math.PI * i) / n);
    channel[i] += (mid - channel[i]) * mix;
    channel[last - i] += (mid - channel[last - i]) * mix;
  }
}

// Decode with the same clock as the master recordings. Web Audio resamples
// the loop on output, including on devices whose hardware clock is 48 kHz.
export async function readPart({ frames, encoded }: Section) {
  const decoder = new OfflineAudioContext(2, 1, scoreRate);
  const raw = await decoder.decodeAudioData(encoded.slice().buffer);
  const first = scoreRate * padding;
  if (raw.numberOfChannels !== 2 || raw.length < first + frames)
    throw Error("short zone track");
  const audio = decoder.createBuffer(2, frames, scoreRate);
  for (let i = 0; i < 2; i++) {
    const samples = audio.getChannelData(i);
    raw.copyFromChannel(samples, i, first);
    softenSeam(samples, scoreRate);
  }
  return audio;
}
