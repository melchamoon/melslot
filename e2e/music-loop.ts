import type { Page } from "@playwright/test";
import { bonusTracks, type BonusMusic } from "../src/bonus-track.ts";
import { expect } from "./fixtures.ts";

interface MusicEntry {
  frames: number;
  offset: number;
  seconds: number;
  rate: number;
  loop: number;
  stereo: boolean;
  gap: number;
  muted: boolean;
  preview?: { clip: string; speed: number };
}
declare global {
  interface Window {
    nowPlaying: MusicEntry[];
    readonly loopLevel: number | undefined;
    tails: number[];
  }
}

export function listen() {
  window.nowPlaying = [];
  window.tails = [];
  const proto = AudioBufferSourceNode.prototype;
  // Observe the individual loop before the user's sliders and muted output.
  let loop: GainNode | undefined;
  Object.defineProperty(window, "loopLevel", { get: () => loop?.gain.value });
  proto.connect = new Proxy(Reflect.get(proto, "connect"), {
    apply(fn, source: AudioBufferSourceNode, args: [AudioNode]) {
      if (source.loop && args[0] instanceof GainNode) loop = args[0];
      return Reflect.apply(fn, source, args);
    },
  });
  proto.start = new Proxy(Reflect.get(proto, "start"), {
    apply(fn, source: AudioBufferSourceNode, args: number[]) {
      const audio = source.buffer;
      if (source.loop && audio) {
        let gap = 0;
        for (let i = 0; i < audio.numberOfChannels; i++) {
          const channel = audio.getChannelData(i);
          gap = Math.max(
            gap,
            Math.abs(channel[0] - channel[channel.length - 1]),
          );
        }
        const out = source.context.destination;
        const video = document.querySelector<HTMLVideoElement>(
          ".lcd > video:not([hidden]), #screening:not([hidden])",
        );
        const trial =
          video && !video.hidden && !video.paused && source.loopEnd > 100
            ? {
                preview: {
                  clip: video.getAttribute("src") ?? "",
                  speed: video.playbackRate,
                },
              }
            : {};
        window.nowPlaying.push({
          ...trial,
          frames: audio.length,
          offset: args[1] ?? 0,
          rate: audio.sampleRate,
          loop: source.loopEnd,
          seconds: audio.duration,
          gap,
          stereo: audio.numberOfChannels === 2,
          muted: out instanceof GainNode && out.gain.value === 0,
        });
      }
      return Reflect.apply(fn, source, args);
    },
  });
  proto.stop = new Proxy(Reflect.get(proto, "stop"), {
    apply(fn, source: AudioBufferSourceNode, args: number[]) {
      if (source.loop)
        window.tails.push((args[0] ?? 0) - source.context.currentTime);
      return Reflect.apply(fn, source, args);
    },
  });
}
export async function played(page: Page) {
  return page.evaluate(() => window.nowPlaying);
}
export async function mix(page: Page, level: number) {
  await expect
    .poll(() => page.evaluate(() => window.loopLevel ?? -1))
    .toBeCloseTo(level, 4);
}
export async function verifyLoop(page: Page, frames: number) {
  await expect
    .poll(async () => (await played(page)).at(-1)?.frames)
    .toBe(frames);
  expect((await played(page)).at(-1)).toEqual({
    frames,
    offset: 0,
    rate: 44100,
    gap: 0,
    stereo: true,
    muted: true,
    loop: frames / 44100,
    seconds: frames / 44100,
  });
}
// Assert the decoded audio and its full loop. Even the two 155 BPM songs
// differ by more than a second. Allow only the decoder's MP3 padding.
export async function checkSong(page: Page, key: BonusMusic) {
  const track = bonusTracks[key];
  await expect
    .poll(
      async () => {
        const last = (await played(page)).at(-1);
        return last && !last.preview
          ? Math.abs(last.seconds - track.duration)
          : Infinity;
      },
      { timeout: 9000, message: track.title },
    )
    .toBeLessThan(0.15);
  const playing = (await played(page)).at(-1)!;
  expect(playing).toMatchObject({
    stereo: true,
    rate: 44100,
    muted: true,
    offset: 0,
  });
  expect(playing.loop).toBe(playing.seconds);
  await mix(page, key === "driveBonus" ? 0.39 : 0.69);
  await expect(page.locator("main")).toHaveCSS(
    "--beat",
    60000 / track.bpm + "ms",
  );
}
