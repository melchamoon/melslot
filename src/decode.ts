/** A stretch of a recording that a decoder understands on its own. */
export interface Piece {
  data: ArrayBuffer;
  /** Where its sound begins in the recording. Counted at the wanted rate. */
  at: number;
  /** Frames at its beginning that only bring the decoder up to speed. */
  lead: number;
  /** Frames that count, after the lead. */
  frames: number;
}
interface Unit {
  from: number;
  /** Where the sound of the unit begins, at the rate of the recording. */
  at: number;
}
interface Recording {
  rate: number;
  /** Every piece starts with these bytes. */
  head: Uint8Array;
  units: Unit[];
  end: Unit;
  /** The units that a decoder needs before its output is right. */
  warm: number;
  /** Sound to leave out at either end. */
  trim: readonly [number, number];
  /** The decoder drops this much at the start of every piece. */
  dropped: number;
}

/** About as long as a piece lasts, in seconds. */
const pieceSeconds = 4;
/** Pieces that are decoded at the same time. */
const lanes = 3;

const kilobits = [
  0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320,
];
const mpegFrame = 1152;
/** What every MPEG decoder adds in front of the delay of the encoder. */
const mpegDelay = 529;

function readMpeg(bytes: Uint8Array): Recording | undefined {
  const rate = 44100;
  const text = (at: number, length: number) =>
    String.fromCharCode(...bytes.subarray(at, at + length));
  let at = 0;
  // An ID3 tag gives its size in bytes of seven bits.
  if (text(0, 3) === "ID3")
    at = 10 + bytes.subarray(6, 10).reduce((sum, byte) => sum * 128 + byte, 0);
  const units: Unit[] = [];
  let trim: Recording["trim"] = [0, 0];
  let first = true;
  // Stereo in MPEG-1 Layer III at 44.1 kHz. Anything else stays whole.
  while (bytes[at] === 0xff && (bytes[at + 1] & 0xfe) === 0xfa) {
    const kbps = kilobits[bytes[at + 2] >> 4];
    if (!kbps || bytes[at + 2] & 0x0c || bytes[at + 3] >> 6 === 3)
      return undefined;
    const size =
      Math.floor((144000 * kbps) / rate) + ((bytes[at + 2] >> 1) & 1);
    const tag = at + 36;
    if (first && ["Info", "Xing"].includes(text(tag, 4))) {
      // The first frame can describe the others. It holds no sound itself.
      const [a, b, c] = bytes.subarray(tag + 141, tag + 144);
      const padding = ((b & 15) << 8) | c;
      if (padding < mpegDelay) return undefined;
      trim = [((a << 4) | (b >> 4)) + mpegDelay, padding - mpegDelay];
    } else units.push({ from: at, at: units.length * mpegFrame });
    first = false;
    at += size;
  }
  if (!units.length || at > bytes.length) return undefined;
  const end = { from: at, at: units.length * mpegFrame };
  const head = new Uint8Array();
  return { rate, head, units, end, warm: 8, trim, dropped: 0 };
}

function readOgg(bytes: Uint8Array): Recording | undefined {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const pages: { from: number; continued: boolean; until: number }[] = [];
  let at = 0;
  while (at + 27 <= bytes.length && view.getUint32(at) === 0x4f676753) {
    const segments = bytes[at + 26];
    pages.push({
      from: at,
      continued: !!(bytes[at + 5] & 1),
      until: Number(view.getBigInt64(at + 6, true)),
    });
    const body = at + 27 + segments;
    at = bytes.subarray(at + 27, body).reduce((sum, n) => sum + n, body);
  }
  // Opus begins with a page for the format and one for the title.
  const format = 27 + bytes[26];
  if (at !== bytes.length || pages.length < 4) return undefined;
  if (String.fromCharCode(...bytes.subarray(format, format + 8)) !== "OpusHead")
    return undefined;
  const sound = pages.slice(2);
  if (sound.some(({ continued, until }) => continued || until < 0))
    return undefined;
  const dropped = view.getUint16(format + 10, true);
  return {
    rate: 48000,
    head: bytes.subarray(0, sound[0].from),
    units: sound.map(({ from }, i) => ({
      from,
      at: i ? sound[i - 1].until : 0,
    })),
    end: { from: at, at: sound.at(-1)!.until },
    warm: 1,
    trim: [dropped, 0],
    dropped,
  };
}

/**
 * Cuts a recording into pieces that overlap. Put together again they hold the
 * same sound as the whole. Resolves to nothing for a format it does not know.
 */
export function cut(bytes: Uint8Array, rate: number) {
  const recording = bytes[0] === 0x4f ? readOgg(bytes) : readMpeg(bytes);
  if (!recording) return undefined;
  const { units, end, head, warm, trim, dropped } = recording;
  const ratio = rate / recording.rate;
  // The resampler starts anew in every piece. Only where both rates have a
  // frame at the same moment does it go on as if it had never stopped.
  const seams = units.flatMap(({ at }, i) =>
    Number.isInteger((at * rate) / recording.rate) ? [i] : [],
  );
  const length = Math.floor((end.at - trim[0] - trim[1]) * ratio);
  const start = Math.round((trim[0] - dropped) * ratio);
  const pieces: Piece[] = [];
  let seam = 0;
  while (seam < seams.length) {
    const from = units[seams[seam]].at;
    let next = seam + 1;
    while (
      next < seams.length &&
      units[seams[next]].at - from < pieceSeconds * recording.rate
    )
      next++;
    let early = seam;
    while (early > 0 && seams[seam] - seams[early] < warm) early--;
    if (seam && seams[seam] - seams[early] < warm) return undefined;
    // One more unit, for the resampler looks a little ahead.
    const last = units[(seams[next] ?? units.length) + 1] ?? end;
    const begin = units[seams[early]];
    const until = next < seams.length ? units[seams[next]].at : end.at;
    const body = bytes.subarray(begin.from, last.from);
    const packed = new Uint8Array(head.length + body.length);
    packed.set(head);
    packed.set(body, head.length);
    pieces.push({
      data: packed.buffer,
      at: Math.round(from * ratio) - start,
      lead: Math.round((from - begin.at) * ratio),
      frames: Math.round((until - from) * ratio),
    });
    seam = next;
  }
  return { length, pieces };
}

/** Part of a recording, in frames at the rate of the context. */
export interface Stretch {
  first: number;
  frames: number;
}

/**
 * Chromium copies a decoded recording while the page waits, and a song of three
 * minutes takes 60 MB. Pieces arrive one by one and leave time for a picture in
 * between. The other browsers hand the memory over as it is.
 */
const copies = () =>
  typeof navigator === "object" && "userAgentData" in navigator;

async function decodePieces(
  context: BaseAudioContext,
  { length, pieces }: NonNullable<ReturnType<typeof cut>>,
  stretch: Stretch,
  signal?: AbortSignal,
) {
  const audio = context.createBuffer(
    2,
    Math.min(stretch.frames, length - stretch.first),
    context.sampleRate,
  );
  const waiting = pieces
    .map((piece) => ({ ...piece, at: piece.at - stretch.first }))
    .filter(({ at, frames }) => at + frames > 0 && at < audio.length);
  async function lane() {
    for (let next = waiting.shift(); next; next = waiting.shift()) {
      const { data, at, lead, frames } = next;
      const sound = await context.decodeAudioData(data);
      signal?.throwIfAborted();
      const from = lead + Math.max(0, -at);
      const until = lead + Math.min(frames, audio.length - at);
      // The resampler may round the last frame of a recording away.
      if (sound.numberOfChannels !== 2 || sound.length < until - 1)
        throw Error("short piece");
      for (let i = 0; i < 2; i++)
        audio.copyToChannel(
          sound.getChannelData(i).subarray(from, until),
          i,
          Math.max(0, at),
        );
    }
  }
  try {
    await Promise.all(Array.from({ length: lanes }, lane));
  } finally {
    waiting.length = 0;
  }
  return audio;
}

/** Decodes a recording, or only a stretch of it, without holding the page. */
export async function decode(
  context: BaseAudioContext,
  bytes: Uint8Array<ArrayBuffer>,
  stretch?: Stretch,
  signal?: AbortSignal,
) {
  const { first = 0, frames = Infinity } = stretch ?? {};
  const parts = copies() ? cut(bytes, context.sampleRate) : undefined;
  if (parts && parts.length > first)
    try {
      return await decodePieces(context, parts, { first, frames }, signal);
    } catch {
      // A decoder may refuse a piece. It still gets the whole recording.
      signal?.throwIfAborted();
    }
  const whole = await context.decodeAudioData(bytes.slice().buffer);
  signal?.throwIfAborted();
  const { numberOfChannels, sampleRate } = whole;
  const length = Math.min(frames, whole.length - first);
  if (!stretch || length === whole.length || length <= 0) return whole;
  const audio = context.createBuffer(numberOfChannels, length, sampleRate);
  for (let i = 0; i < numberOfChannels; i++)
    whole.copyFromChannel(audio.getChannelData(i), i, first);
  return audio;
}
