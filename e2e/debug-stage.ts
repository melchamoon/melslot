import type { Page } from "@playwright/test";
import { expect } from "./fixtures.ts";

export const waits = [
  "曲を待つ",
  "時限で映像のみ",
  "別の試写に切替",
  "デコード後に切替",
] as const;
type Recording = {
  aborted: boolean;
  decoding: boolean;
  decoded: boolean;
  starts: { offset: number; film: number; rate: number }[];
  attempts: string[];
};
declare global {
  interface Window {
    recording: Recording;
  }
}

// A cancelled request must never reach the decoder. An in-flight decode,
// however, can complete after a switch; hold its actual PCM until then.
export async function delayedStage(page: Page, path: (typeof waits)[number]) {
  const decode = path === "デコード後に切替";
  const abort = path === "別の試写に切替";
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
    if (!decode) await pending;
    await route.continue();
  });
  await page.addInitScript((hold: boolean) => {
    const record: Recording = (window.recording = {
      aborted: false,
      decoding: false,
      decoded: false,
      starts: [],
      attempts: [],
    });
    const request = window.fetch;
    window.fetch = (input, options) => {
      const url = input instanceof Request ? input.url : String(input);
      if (/\.encore(?:[?#]|$)/.test(url)) {
        options?.signal?.addEventListener("abort", () => {
          record.aborted = true;
        });
      }
      return request(input, options);
    };
    const tracks = OfflineAudioContext.prototype;
    // Chromium makes room for the whole song, then decodes it in pieces.
    const songs = new WeakSet<OfflineAudioContext>();
    tracks.createBuffer = new Proxy(Reflect.get(tracks, "createBuffer"), {
      apply(fn, ctx: OfflineAudioContext, args: [number, number, number]) {
        if (args[1] / args[2] > 170) songs.add(ctx);
        return Reflect.apply(fn, ctx, args);
      },
    });
    tracks.decodeAudioData = new Proxy(Reflect.get(tracks, "decodeAudioData"), {
      apply(fn, ctx: OfflineAudioContext, args: [ArrayBuffer]) {
        const loaded: Promise<AudioBuffer> = Reflect.apply(fn, ctx, args);
        return loaded.then(async (buffer) => {
          if (buffer.duration <= 170 && !songs.has(ctx)) return buffer;
          record.decoding = true;
          if (hold)
            await new Promise<void>((resolve) => {
              window.addEventListener("release-bonus-pcm", () => resolve(), {
                once: true,
              });
            });
          record.decoded = true;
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
        if (node.loop && node.loopEnd > 170) {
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
  }, decode);
  const read = () => page.evaluate(() => window.recording);
  return {
    read,
    requests: () => requests,
    switching: abort || decode,
    async beforeSwitch() {
      if (decode)
        await expect
          .poll(async () => (await read()).decoding, { timeout: 12000 })
          .toBe(true);
    },
    async release() {
      if (abort || decode) expect((await read()).aborted).toBe(true);
      release();
      if (abort) {
        expect((await read()).decoding).toBe(false);
        return;
      }
      if (decode)
        await page.evaluate(() =>
          window.dispatchEvent(new Event("release-bonus-pcm")),
        );
      await expect
        .poll(async () => (await read()).decoded, { timeout: 12000 })
        .toBe(true);
    },
  };
}
