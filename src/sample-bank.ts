import { inflate } from "./inflate.ts";

export const rewardCues = [
  "bell",
  "melon",
  "cherry",
  "practiceBlue",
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
  // The golden lightning that wakes the title of DUAL DRIVE.
  "driveBolt",
  // Repeats until the reels have kept their distance from the last game.
  "waitTone",
] as const;
export const cues = packedCues.filter((key) => key !== null);
export type Cue = (typeof cues)[number];
// The sounds of an ordinary game. Their bank is part of the program, so even the
// first press is heard. The others follow in a bank of their own.
export const basicCues: readonly Cue[] = [
  "reelStop",
  "bet",
  "bell",
  "melon",
  "cherry",
  "dialogue",
];
export const banks = {
  "basic.sfx": basicCues,
  "cabinet.sfx": cues.filter((key) => !basicCues.includes(key)),
} as const;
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
// A bank without the strike gives it no length, and leaves the records of the
// sounds in the other bank empty.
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

/** The first bytes of a bank, which is a file or base64 text. */
function headOf(packed: ArrayBuffer | string, length: number) {
  if (typeof packed !== "string")
    return new DataView(packed, 0, Math.min(length, packed.byteLength));
  const raw = atob(packed.slice(0, 4 * Math.ceil(length / 3)));
  const bytes = new DataView(new ArrayBuffer(Math.min(length, raw.length)));
  for (let i = 0; i < bytes.byteLength; i++)
    bytes.setUint8(i, raw.charCodeAt(i));
  return bytes;
}

export async function readBank<T>(
  packed: ArrayBuffer | string,
  decode: (input: ArrayBuffer) => Promise<T>,
  strike: (pcm: DataView) => T,
  receive?: Receiver<T>,
) {
  const header = headOf(packed, prefixSize);
  if (header.byteLength < prefixSize || header.getUint32(0) !== bankVersion)
    throw Error("cabinet sound bank version");
  const stopSize = header.getUint32(bankHeaderBytes + sampleRecord.size);
  const stopLevel = header.getUint8(bankHeaderBytes + sampleRecord.level) / 100;
  const rest = prefixSize + stopSize;
  if (
    stopSize % strikeFrameBytes ||
    stopSize > strikeFrames * strikeFrameBytes ||
    stopLevel > 1
  )
    throw Error("invalid strike header");
  const head = headOf(packed, rest);
  if (head.byteLength < rest) throw Error("invalid strike header");
  const bank: Bank<T> = new Map();
  // Must run before the first await, including on an offline resume mid-spin.
  if (stopSize) {
    const first = {
      level: stopLevel,
      buffer: strike(new DataView(head.buffer, prefixSize, stopSize)),
    };
    bank.set("reelStop", first);
    receive?.("reelStop", first);
  }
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
  const file = await inflate(packed, rest);
  const records = new DataView(file);
  const jobs: Promise<void>[] = [];
  let at = 0;
  for (const key of packedCues) {
    if (key === "reelStop") continue;
    const from = at + sampleRecord.bytes;
    if (from > file.byteLength) break;
    const level = records.getUint8(at + sampleRecord.level) / 100;
    const size = records.getUint32(at + sampleRecord.size);
    at = from + size;
    if (at > file.byteLength) break;
    if (key && size && level <= (key === "moveTitle" ? 2 : 1))
      jobs.push(load(key, level, file.slice(from, at)));
  }
  await Promise.all(jobs);
  return bank;
}

// Encoded from PCM that opens with its attack, so what comes first is padding.
// The reel lock, the blackout and the title of a move open with their own
// silence, which must stay.
const encodedCues: readonly Cue[] = [
  "reveal",
  "jackpot",
  "stEntry",
  "rise",
  "buildUp",
  "hotCut",
  "mechanism",
  "jackpotHit",
  "sirenHigh",
  "rapidStop",
  "bonusTitle",
  "confirmation",
  ...cues.filter((key) => key.startsWith("overlay")),
];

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
    ...encodedCues,
    "bet",
    "finaleAward",
    "sessionTitle",
    "superSessionTitle",
    "driveBolt",
    "waitTone",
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

/** Reads the basic sounds at once, and the others when their file arrives. */
export async function prepareBank(
  receive: Receiver,
  others: Promise<ArrayBuffer>,
) {
  // Eager inlining keeps Vite, the service worker and the single HTML on the
  // same code path. Node can still import audio.ts without a browser or Vite.
  const payload = import.meta.glob<string>("../assets/basic.sfx", {
    eager: true,
    import: "default",
    query: "?url&inline",
  })["../assets/basic.sfx"];
  // Decode on page load before the first gesture, without any hardware output.
  const offline = new OfflineAudioContext(1, 1, strikePcm.rate);
  const read = (packed: ArrayBuffer | string) =>
    readBank(
      packed,
      (input) => offline.decodeAudioData(input),
      (pcm) =>
        readStrike(pcm, (channels, frames, rate) =>
          offline.createBuffer(channels, frames, rate),
        ),
      (key, sample) => {
        const offset = attackOffset(key, sample.buffer);
        if (offset) sample.offset = offset;
        receive(key, sample);
      },
    );
  await Promise.all([
    read(payload.slice(payload.indexOf(",") + 1)),
    others.then(read),
  ]);
}
