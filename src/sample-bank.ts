// The bank is part of the game program. No public sound files or media URLs.
export const rewardCues = [
  "bell",
  "melon",
  "cherry",
  "skillUp",
  "fullCombo",
] as const;
export const stageCues = [
  "buildUp",
  "normalCut",
  "hotCut",
  "mechanism",
  "jackpotHit",
] as const;
// One moment each: a win, a stop, a title or a cut. The next lever ends them.
export const momentCues = [
  "practiceRed",
  "orderBell",
  "strongSession",
  "middleCherry",
  "gaugeMax",
  "invitation",
  "stampCard",
  "practiceRetry",
  "question",
  "nightPark",
  "hotDialogue",
  "czStop1",
  "czStop2",
  "czStop3",
  "partClear",
  "judgeStart",
  "judgeStop1",
  "judgeStop2",
  "judgeStop3",
  "rainbowCut",
  "victory",
  "bonusStart",
  "drumEntry",
  "guitarEntry",
  "duoEntry",
  "chargeGreen",
  "chargeRed",
  "wagakkiTitle",
  "navMiss",
] as const;
// Made for the stages in the sky and for the omen that beats time. They play
// through the mixer of the stage.
export const zoneCues = [
  "skyVolley",
  "skyShot",
  "skyShotLarge",
  "skyGreen",
  "skyRed",
  "skyRainbow",
  "skySkip",
  "driveGreen",
  "driveRed",
  "driveRainbow",
  "driveGain",
  "driveSlam",
  "driveRise",
  "driveSpace",
  "driveSkip",
  "payChargeOne",
  "payChargeTwo",
  "payGain",
  "payGainRich",
  "beatLever",
  "beatOne",
  "beatTwo",
  "beatThree",
  "driveSlamTop",
  "driveIgnite",
  "driveDepart",
  "payPress",
] as const;
export const packedCues = [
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
  null, // Reserved MSF1 record for the removed blue-seven cue.
  "rise",
  ...stageCues,
  // Keep the opening siren independent of the next reel and award cues.
  "sirenHigh",
  // HSS02 introduction and result variants.
  "overlayIntroAHalf",
  "overlayIntroAOne",
  "overlayIntroBHalf",
  "overlayIntroBOne",
  "overlayIntroCHalf",
  "overlayIntroCOne",
  "overlayIntroDHalf",
  "overlayIntroDOne",
  "overlayResultSmallA",
  "overlayResultSmallB",
  "overlayResultMediumA",
  "overlayResultMediumB",
  "overlayResultLargeA",
  "overlayResultLargeB",
  "overlayResultRainbowA",
  "overlayResultRainbowB",
  "driveBlackout",
  "giftMiss",
  "failure",
  "navLever",
  "rareNav",
  "moveTitle",
  "rapidStop",
  "bonusTitle",
  "episodeHit",
  null, // Keep the retired lamp sound slot in existing MSF1 banks.
  "pageTurn",
  "revivalTitle",
  "sessionRewind",
  // STAR MINE strikes these on the beat of its own song.
  "skyTomMid",
  "skyKick",
  "skyCrash",
  "skyClap",
  "skyPower",
  "skyRiser",
  "skyBoom",
  "skyBurst",
  "skyWhistle",
  "skySoar",
  "skyCrackle",
  "skyChime",
  ...momentCues,
  // The button click, the film accent and the titles of a session outlast
  // the next lever.
  "bet",
  "finaleAward",
  "sessionTitle",
  "superSessionTitle",
  // The total of SKY BONUS and DUAL DRIVE.
  "confirmation",
  ...zoneCues,
] as const;
export const cues = packedCues.filter((key) => key !== null);
export type Cue = (typeof cues)[number];
export const gainIntros = {
  overlayResultSmallA: "overlayIntroAHalf",
  overlayResultSmallB: "overlayIntroAHalf",
  overlayResultMediumB: "overlayIntroBHalf",
  overlayResultLargeB: "overlayIntroCHalf",
} as const satisfies Partial<Record<Cue, Cue>>;
export type GainSound = keyof typeof gainIntros;
export const gainIntroSeconds = 0.5;
// The game and the offline recorder use the same cut and reel accents.
export const cutSounds = {
  normal: "normalCut",
  red: "hotCut",
  rainbow: "rainbowCut",
} as const;
export const sevenApproach = {
  bonus: "reveal",
  double: "reveal",
  blue: "mechanism",
} as const;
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
export const sampleRecord = { level: 0, size: 1, bytes: 5 } as const;
export const bankHeaderBytes = Uint32Array.BYTES_PER_ELEMENT;
export const prefixSize = bankHeaderBytes + sampleRecord.bytes;
export const strikePcm = {
  channels: 2,
  rate: 44100,
  bytesPerSample: 2,
  seconds: 2,
} as const;
export const strikeFrameBytes = strikePcm.channels * strikePcm.bytesPerSample;
export const strikeFrames = strikePcm.rate * strikePcm.seconds;

export function readStrike<T extends Pick<AudioBuffer, "getChannelData">>(
  pcm: DataView,
  create: (channels: number, length: number, rate: number) => T,
) {
  const buffer = create(strikePcm.channels, strikeFrames, strikePcm.rate);
  const left = buffer.getChannelData(0),
    right = buffer.getChannelData(1);
  for (let i = 0; i < pcm.byteLength; i += strikeFrameBytes) {
    left[i / strikeFrameBytes] = pcm.getInt16(i, true) / 32768;
    right[i / strikeFrameBytes] =
      pcm.getInt16(i + strikePcm.bytesPerSample, true) / 32768;
  }
  return buffer;
}

// Unpack one record at a time. A short cue near the front can decode
// while the larger WAVs are still inflating. Read across chunk boundaries
// and allocate the contiguous payload only after its full size is present.
function byteReader(stream: ReadableStream<Uint8Array>) {
  const reader = stream.getReader();
  let chunk: Uint8Array = new Uint8Array();
  async function take(length: number) {
    const slices: Uint8Array[] = [];
    let remaining = length;
    while (remaining) {
      if (!chunk.length) {
        const next = await reader.read();
        if (next.done) return undefined;
        chunk = next.value;
      }
      const n = Math.min(chunk.length, remaining);
      slices.push(chunk.subarray(0, n));
      chunk = chunk.subarray(n);
      remaining -= n;
    }
    const out = new Uint8Array(length);
    let at = 0;
    for (const slice of slices) {
      out.set(slice, at);
      at += slice.length;
    }
    return out.buffer;
  }
  return { take, close: () => reader.cancel() };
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
  const stopSize = header.getUint32(bankHeaderBytes + sampleRecord.size);
  const stopLevel = header.getUint8(bankHeaderBytes + sampleRecord.level) / 100;
  const rest = prefixSize + stopSize;
  if (
    !stopSize ||
    stopSize % strikeFrameBytes ||
    stopSize > strikeFrames * strikeFrameBytes ||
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
  const reader = byteReader(stream);
  async function load(key: Cue, level: number, clip: ArrayBuffer) {
    let buffer: T;
    try {
      buffer = await decode(clip);
    } catch {
      // A missing codec for one sample must not silence the other cues.
      return;
    }
    const sample = { level, buffer };
    bank.set(key, sample);
    receive?.(key, sample);
  }
  const jobs: Promise<void>[] = [];
  try {
    for (const key of packedCues) {
      if (key === "reelStop") continue;
      const record = await reader.take(sampleRecord.bytes);
      if (!record) break;
      const fields = new DataView(record);
      const level = fields.getUint8(sampleRecord.level) / 100;
      const clip = await reader.take(fields.getUint32(sampleRecord.size));
      if (!clip) break;
      if (key && clip.byteLength && level <= (key === "moveTitle" ? 2 : 1))
        jobs.push(load(key, level, clip));
    }
  } finally {
    await reader.close();
  }
  await Promise.all(jobs);
  return bank;
}

// Different MP3 decoders keep different amounts of padding. Keep 1 ms of
// headroom before the first clear transient in either channel. Use a lower
// threshold for the button and reward sounds to preserve softer attacks.
export function attackOffset(
  key: Cue,
  audio: Pick<
    AudioBuffer,
    "sampleRate" | "numberOfChannels" | "getChannelData"
  >,
) {
  const soft = [
    ...rewardCues,
    ...momentCues,
    ...zoneCues,
    "bet",
    "finaleAward",
    "sessionTitle",
    "superSessionTitle",
  ];
  const threshold =
    key === "session" ? 0.05 : soft.some((id) => key === id) ? 0.005 : 0;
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
  const offline = new OfflineAudioContext(1, 1, strikePcm.rate);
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
