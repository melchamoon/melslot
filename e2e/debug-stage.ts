import type { Page } from "@playwright/test";
import { expect } from "./fixtures.ts";

type Recording = {
  decoded: boolean;
  starts: { offset: number; film: number; rate: number }[];
  attempts: string[];
};
declare global {
  interface Window {
    recording: Recording;
  }
}

// Let the actual movie, MP3 decoder and gain graph run. Only hold back the
// first response, so a late completion can still reach a different preview.
export async function delayedStage(page: Page) {
  const epoch = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: epoch });
  await page.clock.pauseAt(epoch + 60000);
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  let requests = 0;
  await page.route(/\.encore(?:[?#]|$)/, async (route) => {
    requests++;
    await pending;
    await route.continue();
  });
  await page.addInitScript(() => {
    const record: Recording = (window.recording = {
      decoded: false,
      starts: [],
      attempts: [],
    });
    const tracks = OfflineAudioContext.prototype;
    tracks.decodeAudioData = new Proxy(Reflect.get(tracks, "decodeAudioData"), {
      apply(fn, ctx: OfflineAudioContext, args: [ArrayBuffer]) {
        const loaded: Promise<AudioBuffer> = Reflect.apply(fn, ctx, args);
        return loaded.then((buffer) => {
          if (buffer.duration > 180) record.decoded = true;
          return buffer;
        });
      },
    });
    const player = HTMLMediaElement.prototype;
    player.play = new Proxy(Reflect.get(player, "play"), {
      apply(fn, v: HTMLMediaElement, args: []) {
        if (v.matches(".lcd > video"))
          record.attempts.push(v.src.split("/").pop()!);
        return Reflect.apply(fn, v, args);
      },
    });
    const sources = AudioBufferSourceNode.prototype;
    sources.start = new Proxy(Reflect.get(sources, "start"), {
      apply(fn, node: AudioBufferSourceNode, args: number[]) {
        if (node.loop && node.loopEnd > 180) {
          const film =
            document.querySelector<HTMLVideoElement>(".lcd > video")!;
          const latency =
            node.context instanceof AudioContext
              ? node.context.outputLatency || 0
              : 0;
          record.starts.push({
            offset: (args[1] ?? 0) - latency,
            film: film.currentTime,
            rate: film.playbackRate,
          });
        }
        return Reflect.apply(fn, node, args);
      },
    });
  });
  const read = () => page.evaluate(() => window.recording);
  return {
    read,
    requests: () => requests,
    async release() {
      release();
      await expect
        .poll(async () => (await read()).decoded, { timeout: 12000 })
        .toBe(true);
    },
  };
}
