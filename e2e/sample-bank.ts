import type { Page } from "@playwright/test";
import { expect } from "./fixtures.ts";

declare global {
  interface Window {
    cabinetAudio: {
      loaded: number[];
      boosts: number;
      muted: boolean;
    };
  }
}

// In a real offline production build we have no debug flags or module access.
// Observe the decoder, then the sound of a normal high state transition.
export function observeBank() {
  const audio: Window["cabinetAudio"] = (window.cabinetAudio = {
    loaded: [] as number[],
    boosts: 0,
    muted: true,
  });
  const ctx = OfflineAudioContext.prototype;
  ctx.decodeAudioData = new Proxy(Reflect.get(ctx, "decodeAudioData"), {
    apply(fn, context: OfflineAudioContext, args: [ArrayBuffer]) {
      const task: Promise<AudioBuffer> = Reflect.apply(fn, context, args);
      return task.then((buffer) => {
        audio.loaded.push(buffer.duration);
        return buffer;
      });
    },
  });
  const sources = AudioBufferSourceNode.prototype;
  sources.start = new Proxy(Reflect.get(sources, "start"), {
    apply(start, node: AudioBufferSourceNode, args: number[]) {
      if (node.buffer && Math.abs(node.buffer.duration - 0.888) < 0.05) {
        audio.boosts++;
        const output = node.context.destination;
        audio.muted = output instanceof GainNode && output.gain.value === 0;
      }
      return Reflect.apply(start, node, args);
    },
  });
}

export async function expectBank(page: Page) {
  // The preceding round checked save recovery. Start fresh and make the first
  // draw a strong session pattern in normal mode, without any debug controls.
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.evaluate(() => {
    Math.random = () => 0.001;
  });
  const read = () => page.evaluate(() => window.cabinetAudio);
  await expect.poll(async () => (await read()).loaded.length).toBe(4);
  const before = await read();
  for (const seconds of [0.888, 0.966, 1.279, 4.726]) {
    expect(before.loaded.some((n) => Math.abs(n - seconds) < 0.07)).toBe(true);
  }
  expect(before.boosts).toBe(0);
  await page.click("#lowerPanel");
  for (const key of ["1", "2", "3"]) await page.keyboard.press(key);
  await expect(page.locator("#boost")).toBeVisible();
  await expect.poll(async () => (await read()).boosts).toBe(1);
  expect((await read()).muted).toBe(true);
}
