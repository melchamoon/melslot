import type { Cue } from "../src/sample-bank.ts";
import { stMusicDelay } from "../src/st-music.ts";
import { readBanks } from "../tools/read-banks.ts";
import { expect, test } from "./fixtures.ts";

// The long effects are encoded, so their sound exists only after the decoder of
// the browser. Measure that against what the originals were like.
const rate = 44100;
/** Where the first clear sample of the original was, and its length. */
const originals: Partial<Record<Cue, [first: number, frames: number]>> = {
  freeze: [95, 42614],
  reveal: [0, 208410],
  jackpot: [1, 10 * rate],
  stEntry: [1, 7 * rate],
  rise: [1, 4 * rate],
  rapidStop: [1, 4 * rate],
  bonusTitle: [1, 5 * rate],
  confirmation: [23, 5 * rate],
  moveTitle: [1102, 116707],
  buildUp: [35, 4 * rate],
  hotCut: [1, 5 * rate],
  mechanism: [1, 10 * rate],
  jackpotHit: [1, 6 * rate],
  driveBlackout: [95, 126147],
  sirenHigh: [0, 7 * rate],
  overlayIntroAHalf: [0, 2 * rate],
  overlayIntroAOne: [0, 2 * rate],
  overlayIntroBHalf: [0, 2 * rate],
  overlayIntroBOne: [0, 2 * rate],
  overlayIntroCHalf: [0, 2 * rate],
  overlayIntroCOne: [0, 2 * rate],
  overlayIntroDHalf: [0, 2 * rate],
  overlayIntroDOne: [0, 2 * rate],
  overlayResultSmallA: [0, 5 * rate],
  overlayResultSmallB: [1, 5 * rate],
  overlayResultMediumA: [0, 5 * rate],
  overlayResultMediumB: [1, 5 * rate],
  overlayResultLargeA: [0, 5 * rate],
  overlayResultLargeB: [1, 5 * rate],
  overlayResultRainbowA: [0, 5 * rate],
  overlayResultRainbowB: [1, 5 * rate],
};

test("圧縮した長い効果音が、原音と同じ位置・長さ・重なりで鳴る", async ({
  page,
}) => {
  const bank = await readBanks(
    async (clip) => Buffer.from(clip),
    (pcm) => Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength),
  );
  const clips = Object.keys(originals).map((name) => {
    const [key, { buffer }] = [...bank].find(([id]) => id === name)!;
    return [key, buffer.toString("base64")] as const;
  });
  const heard = await page.evaluate(
    async ({ files, hz, delay }) => {
      const decoder = new OfflineAudioContext(2, 1, hz);
      const sounds = new Map<string, Float32Array[]>();
      for (const [key, text] of files) {
        const bytes = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
        const audio = await decoder.decodeAudioData(bytes.buffer);
        sounds.set(key, [audio.getChannelData(0), audio.getChannelData(1)]);
      }
      const loud = (sides: Float32Array[], from: number, seconds: number) => {
        const first = Math.round(from * hz);
        const parts = sides.map((side) =>
          side.subarray(first, first + Math.round(seconds * hz)),
        );
        const power = parts.flatMap((part) => [...part]);
        return (
          10 *
          Math.log10(power.reduce((sum, v) => sum + v * v, 0) / power.length)
        );
      };
      const title = sounds.get("moveTitle")!;
      const entry = sounds.get("stEntry")!;
      return {
        shapes: [...sounds].map(([key, sides]) => ({
          key,
          first: Math.min(
            ...sides.map((side) => side.findIndex((v) => Math.abs(v) >= 0.005)),
          ),
          frames: sides[0].length,
        })),
        hits: [0, 1, 2, 3].map((n) => loud(title, 0.025 + n * 0.12, 0.05)),
        gaps: [0, 1, 2].map((n) => loud(title, 0.025 + n * 0.12 + 0.11, 0.008)),
        tail: [-1000, 0, 300].map((ms) =>
          loud(entry, (delay + ms) / 1000, 0.05),
        ),
        siren: Math.max(
          ...sounds
            .get("sirenHigh")!
            .map((side) => Math.max(...side.subarray(0, 44).map(Math.abs))),
        ),
        jackpot: sounds
          .get("jackpotHit")!
          .map((side) => [...side.slice(0, hz)]),
      };
    },
    { files: clips, hz: rate, delay: stMusicDelay },
  );
  for (const { key, first, frames } of heard.shapes) {
    const [start, length] = Object.entries(originals).find(
      ([name]) => name === key,
    )![1];
    // Within a millisecond, which nobody hears against the picture.
    expect(Math.abs(first - start), key + "の鳴り始め").toBeLessThanOrEqual(44);
    expect(frames - length, key + "の長さ").toBeGreaterThanOrEqual(0);
    expect(frames - length, key + "の長さ").toBeLessThan(500);
  }

  // Four equal strikes. The first three fade before the next, the last rings on.
  for (const hit of heard.hits)
    expect(Math.abs(hit - heard.hits[3])).toBeLessThan(0.5);
  for (const gap of heard.gaps) expect(gap).toBeLessThan(heard.hits[3] - 12);

  // The song takes over from a tail that is almost gone.
  const level = 20 * Math.log10(bank.get("stEntry")!.level);
  const [before, now, later] = heard.tail.map((db) => db + level);
  expect(now).toBeGreaterThan(-42.3);
  expect(now).toBeLessThan(-41.7);
  expect(before).toBeGreaterThan(now + 12);
  expect(later).toBeLessThan(now - 5);

  expect(heard.siren, "サイレンは最初の1msから鳴る").toBeGreaterThan(0.25);

  // The strike and the jackpot of a landing stay below the output knee.
  const strike = bank.get("reelStop")!;
  const jackpot = bank.get("jackpotHit")!;
  let peak = 0;
  for (const [side, wave] of heard.jackpot.entries())
    for (const [i, value] of wave.entries()) {
      const at = 4 * i + 2 * side;
      const stop =
        at < strike.buffer.length ? strike.buffer.readInt16LE(at) / 32768 : 0;
      peak = Math.max(
        peak,
        Math.abs(value * jackpot.level + stop * strike.level),
      );
    }
  expect(peak).toBeGreaterThan(0.33);
  expect(peak).toBeLessThan(0.625);
});
