import type { Page } from "@playwright/test";
import { expect } from "./fixtures.ts";

declare global {
  interface Window {
    chimes: {
      name: (sample: AudioBuffer) => string | undefined;
      ready: string[];
      played: string[];
      beforeAttack: number[];
      muted: boolean;
    };
  }
}

// Encoded lengths distinguish the exact bank entries even when a decoder
// pads a mono cherry to almost the same duration as a dialogue bubble.
// Label the original AudioBuffers, without replacing the decoder or mixer.
export function observeChimes() {
  const sizes: Record<number, string> = {
    8455: "dialogue",
    111847: "bell",
    27682: "melon",
    21412: "cherry",
    12504: "skillUp",
    36041: "fullCombo",
    23502: "excellent",
  };
  const names = new WeakMap<AudioBuffer, string>();
  const log: Window["chimes"] = (window.chimes = {
    name: (buffer: AudioBuffer) => names.get(buffer),
    ready: [] as string[],
    played: [] as string[],
    beforeAttack: [] as number[],
    muted: true,
  });
  const decoder = OfflineAudioContext.prototype;
  decoder.decodeAudioData = new Proxy(Reflect.get(decoder, "decodeAudioData"), {
    apply(fn, context: OfflineAudioContext, args: [ArrayBuffer]) {
      const cue = sizes[args[0].byteLength];
      const task: Promise<AudioBuffer> = Reflect.apply(fn, context, args);
      if (!cue) return task;
      return task.then((buffer) => {
        names.set(buffer, cue);
        if (
          buffer.numberOfChannels === (cue === "bell" ? 2 : 1) &&
          buffer.sampleRate === 44100
        )
          log.ready.push(cue);
        return buffer;
      });
    },
  });
  const source = AudioBufferSourceNode.prototype;
  source.start = new Proxy(Reflect.get(source, "start"), {
    apply(fn, node: AudioBufferSourceNode, args: number[]) {
      const sample = node.buffer;
      const cue = sample && names.get(sample);
      if (cue && cue !== "dialogue") {
        const output = node.context.destination;
        log.muted &&= output instanceof GainNode && output.gain.value === 0;
        log.played.push(cue);
        const first = Math.min(
          ...Array.from({ length: sample.numberOfChannels }, (_, channel) => {
            const index = sample
              .getChannelData(channel)
              .findIndex((v) => Math.abs(v) >= 0.005);
            return index < 0 ? Infinity : index;
          }),
        );
        log.beforeAttack.push(first / sample.sampleRate - (args[1] ?? 0));
      }
      return Reflect.apply(fn, node, args);
    },
  });
}

export async function readyChimes(page: Page) {
  await expect
    .poll(() => page.evaluate(() => window.chimes.ready.slice().sort()))
    .toEqual([
      "bell",
      "cherry",
      "dialogue",
      "excellent",
      "fullCombo",
      "melon",
      "skillUp",
    ]);
}

export async function expectChimes(page: Page, ...expected: string[]) {
  const log = await page.evaluate(() => {
    const { played, muted, beforeAttack } = window.chimes;
    return { played, muted, beforeAttack };
  });
  expect(log.played).toEqual(expected);
  expect(log.muted).toBe(true);
  for (const time of log.beforeAttack) expect(time).toBeCloseTo(0.001, 4);
}
