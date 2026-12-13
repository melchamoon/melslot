// The bank is part of the game program. No public sound files or media URLs.
export const rewardCues = [
  "bell",
  "melon",
  "cherry",
  "skillUp",
  "fullCombo",
  "excellent",
] as const;
export const cues = [
  "freeze",
  "reveal",
  "power",
  "dialogue",
  "result",
  "session",
  "reelStop",
  "jackpot",
  "stEntry",
  ...rewardCues,
  "rise",
] as const;
export type Cue = (typeof cues)[number];
export type Sample<T = AudioBuffer> = {
  level: number;
  buffer: T;
  offset?: number;
};
export type Bank<T = AudioBuffer> = Map<Cue, Sample<T>>;
export type Receiver<T = AudioBuffer> = (key: Cue, sample: Sample<T>) => void;

// MSF1 stores the first strike as interleaved PCM ahead of the deflated
// archive. Any zero-only tail is implicit, including the original duration.
export const bankVersion = 0x4d534631;
export const strikeFrames = 88200;
export const prefixSize = 9;

export function readStrike<T extends Pick<AudioBuffer, "getChannelData">>(
  pcm: DataView,
  create: (channels: number, length: number, rate: number) => T,
) {
  const buffer = create(2, strikeFrames, 44100);
  const left = buffer.getChannelData(0),
    right = buffer.getChannelData(1);
  for (let i = 0; i < pcm.byteLength; i += 4) {
    left[i / 4] = pcm.getInt16(i, true) / 32768;
    right[i / 4] = pcm.getInt16(i + 2, true) / 32768;
  }
  return buffer;
}

export async function readBank<T>(
  bytes: ArrayBuffer,
  decode: (input: ArrayBuffer) => Promise<T>,
  strike: (pcm: DataView) => T,
  receive?: Receiver<T>,
) {
  const header = new DataView(bytes);
  if (header.byteLength < prefixSize || header.getUint32(0) !== bankVersion)
    throw Error("cabinet sound bank version");
  const stopSize = header.getUint32(5);
  const stopLevel = header.getUint8(4) / 100;
  const rest = prefixSize + stopSize;
  if (
    !stopSize ||
    stopSize % 4 ||
    stopSize > strikeFrames * 4 ||
    rest > bytes.byteLength ||
    stopLevel > 1
  )
    throw Error("invalid strike header");
  const bank: Bank<T> = new Map();
  // Must run before the first await, including on an offline resume mid-spin.
  const first = {
    level: stopLevel,
    buffer: strike(new DataView(bytes, prefixSize, stopSize)),
  };
  bank.set("reelStop", first);
  receive?.("reelStop", first);
  const stream = new Blob([new Uint8Array(bytes, rest)])
    .stream()
    .pipeThrough(new DecompressionStream("deflate"));
  const data = await new Response(stream).arrayBuffer();
  const info = new DataView(data);
  let at = 0;
  const jobs = cues.map(async (key) => {
    if (key === "reelStop") return;
    if (at + 5 > data.byteLength) return;
    const level = info.getUint8(at) / 100;
    const size = info.getUint32(at + 1);
    const start = at + 5;
    at = start + size;
    if (at > data.byteLength || !size || level > 1) return;
    let buffer: T;
    try {
      buffer = await decode(data.slice(start, at));
    } catch {
      // A missing codec for one sample must not silence the other cues.
      return;
    }
    const sample = { level, buffer };
    bank.set(key, sample);
    receive?.(key, sample);
  });
  await Promise.all(jobs);
  return bank;
}

// Different MP3 decoders keep different amounts of padding. Keep 1 ms of
// headroom before the first clear transient in either channel. The six
// quieter MP3s have a soft attack, so retain the start of their rise.
export function attackOffset(
  key: Cue,
  audio: Pick<
    AudioBuffer,
    "sampleRate" | "numberOfChannels" | "getChannelData"
  >,
) {
  const threshold =
    key === "session" ? 0.05 : rewardCues.some((id) => key === id) ? 0.005 : 0;
  if (!threshold) return undefined;
  const limit = Math.round(audio.sampleRate / 10);
  let first = limit;
  for (let channel = 0; channel < audio.numberOfChannels; channel++) {
    const data = audio.getChannelData(channel);
    for (let i = 0; i < Math.min(first, data.length); i++) {
      if (Math.abs(data[i]) < threshold) continue;
      first = i;
      break;
    }
  }
  return first === limit ? 0 : Math.max(0, first / audio.sampleRate - 0.001);
}

export async function prepareBank(receive?: Receiver) {
  // Eager inlining keeps Vite, the service worker and the single HTML on the
  // same code path. Node can still import audio.ts without a browser or Vite.
  const payload = import.meta.glob<string>("../assets/cabinet.sfx", {
    eager: true,
    import: "default",
    query: "?url&inline",
  })["../assets/cabinet.sfx"];
  // Fill the bank directly instead of iterating over millions of characters
  // through an intermediate array on the first frame.
  const raw = atob(payload.slice(payload.indexOf(",") + 1));
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  // Decode on page load before the first gesture, without any hardware output.
  const offline = new OfflineAudioContext(1, 1, 44100);
  return readBank(
    bytes.buffer,
    (input) => offline.decodeAudioData(input),
    (pcm) =>
      readStrike(pcm, (channels, frames, rate) =>
        offline.createBuffer(channels, frames, rate),
      ),
    (key, sample) => {
      const offset = attackOffset(key, sample.buffer);
      if (offset) sample.offset = offset;
      receive?.(key, sample);
    },
  );
}
