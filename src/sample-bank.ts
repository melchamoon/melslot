// The bank is part of the game program. No public sound files or media URLs.
export const cues = [
  "freeze",
  "reveal",
  "power",
  "dialogue",
  "notice",
  "result",
  "session",
] as const;
export type Cue = (typeof cues)[number];
export type Sample<T = AudioBuffer> = {
  level: number;
  buffer: T;
  offset?: number;
};
export type Bank<T = AudioBuffer> = Map<Cue, Sample<T>>;

export async function readBank<T>(
  bytes: ArrayBuffer,
  decode: (input: ArrayBuffer) => Promise<T>,
) {
  const stream = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream("deflate"));
  const data = await new Response(stream).arrayBuffer();
  const info = new DataView(data);
  const bank: Bank<T> = new Map();
  let at = 0;
  const jobs = cues.map(async (key) => {
    const level = info.getUint8(at) / 100;
    const size = info.getUint32(at + 1);
    const start = at + 5;
    at = start + size;
    if (at > data.byteLength || !size || level > 1) return;
    try {
      const buffer = await decode(data.slice(start, at));
      bank.set(key, { level, buffer });
    } catch {
      // A missing codec for one sample must not silence the other three.
    }
  });
  await Promise.all(jobs);
  return bank;
}

// Different MP3 decoders keep different amounts of padding. Keep 1 ms of
// headroom before the first clear transient in either stereo channel.
export function sessionOffset(
  audio: Pick<
    AudioBuffer,
    "sampleRate" | "numberOfChannels" | "getChannelData"
  >,
) {
  const limit = Math.round(audio.sampleRate / 10);
  let first = limit;
  for (let channel = 0; channel < audio.numberOfChannels; channel++) {
    const data = audio.getChannelData(channel);
    for (let i = 0; i < Math.min(first, data.length); i++) {
      if (Math.abs(data[i]) < 0.05) continue;
      first = i;
      break;
    }
  }
  return first === limit ? 0 : Math.max(0, first / audio.sampleRate - 0.001);
}

export async function prepareBank() {
  // Eager inlining keeps Vite, the service worker and the single HTML on the
  // same code path. Node can still import audio.ts without a browser or Vite.
  const payload = import.meta.glob<string>("../assets/cabinet.sfx", {
    eager: true,
    import: "default",
    query: "?url&inline",
  })["../assets/cabinet.sfx"];
  const bytes = Uint8Array.from(atob(payload.split(",")[1]), (c) =>
    c.charCodeAt(0),
  );
  // Decode on page load before the first gesture, without any hardware output.
  const offline = new OfflineAudioContext(1, 1, 44100);
  const bank = await readBank(bytes.buffer, (input) =>
    offline.decodeAudioData(input),
  );
  const session = bank.get("session");
  if (session) session.offset = sessionOffset(session.buffer);
  return bank;
}
