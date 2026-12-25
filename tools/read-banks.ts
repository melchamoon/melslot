import { readFileSync } from "node:fs";
import {
  type Bank,
  banks,
  cues,
  readBank,
  type Sample,
} from "../src/sample-bank.ts";

/** Reads every cue of the game, in the order of the list, from both banks. */
export async function readBanks<T>(
  decode: (input: ArrayBuffer) => Promise<T>,
  strike: (pcm: DataView) => T,
) {
  const found: Bank<T> = new Map();
  for (const file of Object.keys(banks)) {
    const packed = Uint8Array.from(readFileSync("assets/" + file)).buffer;
    await readBank(packed, decode, strike, (key, sample) =>
      found.set(key, sample),
    );
  }
  return new Map(
    cues.map((key): [typeof key, Sample<T>] => {
      const sample = found.get(key);
      if (!sample) throw Error("効果音パックにない音です: " + key);
      return [key, sample];
    }),
  );
}
