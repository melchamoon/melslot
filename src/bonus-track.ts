import recordings from "./bonus-tracks.json" with { type: "json" };

export const bonusTracks = recordings;
export type BonusMusic = keyof typeof bonusTracks;
export function isBonusMusic(mode: string): mode is BonusMusic {
  return Object.hasOwn(bonusTracks, mode);
}
export const bonusTitle = bonusTracks.originalBonus.title;
export const bonusBpm = bonusTracks.originalBonus.bpm;
export const bonusDuration = bonusTracks.originalBonus.duration;
// Each stage film is an eight-beat phrase animated at 120 BPM.
export const performanceRate = (beatMs: number) => 500 / beatMs;
export const bonusRate = 44100;
export const bonusVersion = 0x4d424731; // MBG1
export const bonusHeader = 16;

export async function readBonusRecording(
  data: ArrayBuffer,
  mode: BonusMusic = "originalBonus",
) {
  const { title, bpm } = bonusTracks[mode];
  const inflated = new Blob([data])
    .stream()
    .pipeThrough(new DecompressionStream("deflate"));
  const file = await new Response(inflated).arrayBuffer();
  const view = new DataView(file);
  if (file.byteLength < bonusHeader || view.getUint32(0) !== bonusVersion)
    throw Error("bonus track version");
  const start = bonusHeader + view.getUint16(4);
  if (
    start >= file.byteLength ||
    view.getUint16(6) !== bpm ||
    view.getUint32(8) !== bonusRate ||
    view.getUint32(12) !== file.byteLength - start ||
    new TextDecoder().decode(
      new Uint8Array(file, bonusHeader, start - bonusHeader),
    ) !== title
  )
    throw Error("bonus track metadata");
  return file.slice(start);
}

// Explicit references let Vite fingerprint each recording independently.
// Never glob the assets directory, which also holds private authoring files.
const urls: Record<BonusMusic, () => string> = {
  originalBonus: () => new URL("../assets/bonus.encore", import.meta.url).href,
  singleBonus: () =>
    new URL("../assets/bonus-single.encore", import.meta.url).href,
  blueBonus: () => new URL("../assets/bonus-blue.encore", import.meta.url).href,
  driveBonus: () =>
    new URL("../assets/dual-drive.encore", import.meta.url).href,
};

let decoding: Promise<void> | undefined;
async function decodeBonus(mode: BonusMusic, signal: AbortSignal) {
  // decodeAudioData cannot be aborted. Wait for it before allocating the
  // next recording; the shared barrier itself retains no stereo buffer.
  if (decoding) await decoding;
  signal.throwIfAborted();
  const { archive, duration } = bonusTracks[mode];
  const url = globalThis.melslotFiles?.[archive] ?? urls[mode]();
  const response = await fetch(url, { signal });
  signal.throwIfAborted();
  if (!response.ok) throw Error("bonus track unavailable");
  const bytes = await response.arrayBuffer();
  signal.throwIfAborted();
  const recording = await readBonusRecording(bytes, mode);
  signal.throwIfAborted();
  const decoder = new OfflineAudioContext(2, 1, bonusRate);
  const job = decoder.decodeAudioData(recording);
  decoding = job.then(
    () => undefined,
    () => undefined,
  );
  const audio = await job;
  signal.throwIfAborted();
  // Browser MP3 decoders differ in how they trim the encoder's delay.
  if (
    audio.numberOfChannels !== 2 ||
    !Number.isFinite(audio.duration) ||
    Math.abs(audio.duration - duration) > 0.15
  )
    throw Error("incomplete bonus track");
  return audio;
}

let playing:
  | {
      mode: BonusMusic;
      controller: AbortController;
      ready: Promise<AudioBuffer>;
    }
  | undefined;
export function clearBonusTrack() {
  globalThis.removeEventListener?.("online", clearBonusTrack);
  playing?.controller.abort();
  playing = undefined;
}
export function loadBonusTrack(
  mode: BonusMusic = "originalBonus",
): Promise<AudioBuffer> {
  if (playing?.mode === mode) return playing.ready;
  clearBonusTrack();
  const controller = new AbortController();
  const ready = decodeBonus(mode, controller.signal).catch((error: unknown) => {
    // A late decode error from a superseded song is a cancellation.
    // It must not start fallback music or invalidate the new selection.
    controller.signal.throwIfAborted();
    globalThis.addEventListener?.("online", clearBonusTrack, { once: true });
    throw error;
  });
  playing = { mode, controller, ready };
  return ready;
}
