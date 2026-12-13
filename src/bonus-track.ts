// The bonus recording has a separate archive. Loading the cabinet or the
// four regular loops must not allocate three minutes of stereo PCM.
export const bonusTitle = "最高のスリルを抱きしめて";
export const bonusBpm = 155;
// Each stage film is an eight-beat phrase animated at 120 BPM.
export const performanceRate = (beatMs: number) => 500 / beatMs;
export const bonusRate = 44100;
export const bonusDuration = 180.819542;
export const bonusVersion = 0x4d424731; // MBG1
export const bonusHeader = 16;

export async function readBonusRecording(data: ArrayBuffer) {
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
    view.getUint16(6) !== bonusBpm ||
    view.getUint32(8) !== bonusRate ||
    view.getUint32(12) !== file.byteLength - start ||
    new TextDecoder().decode(
      new Uint8Array(file, bonusHeader, start - bonusHeader),
    ) !== bonusTitle
  )
    throw Error("bonus track metadata");
  return file.slice(start);
}

async function decodeBonus() {
  const url =
    globalThis.melslotFiles?.["bonus.encore"] ??
    new URL("../assets/bonus.encore", import.meta.url).href;
  const response = await fetch(url);
  if (!response.ok) throw Error("bonus track unavailable");
  const recording = await readBonusRecording(await response.arrayBuffer());
  const decoder = new OfflineAudioContext(2, 1, bonusRate);
  const audio = await decoder.decodeAudioData(recording);
  // Browser MP3 decoders differ in how they trim the encoder's delay.
  if (
    audio.numberOfChannels !== 2 ||
    Math.abs(audio.duration - bonusDuration) > 0.15
  )
    throw Error("incomplete bonus track");
  return audio;
}

let playing: Promise<AudioBuffer> | undefined;
export function clearBonusTrack() {
  globalThis.removeEventListener?.("online", clearBonusTrack);
  playing = undefined;
}
export function loadBonusTrack(): Promise<AudioBuffer> {
  if (playing) return playing;
  const job = decodeBonus().catch((error: unknown) => {
    // Do not fetch the entire archive again at every stop, and never let
    // the failure of an old request evict the current bonus on reconnect.
    if (playing === job)
      globalThis.addEventListener?.("online", clearBonusTrack, { once: true });
    throw error;
  });
  playing = job;
  return job;
}
