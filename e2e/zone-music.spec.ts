import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures.ts";
import { forceDetails, forceNext } from "./debug.ts";

interface MusicEntry {
  frames: number;
  seconds: number;
  rate: number;
  loop: number;
  stereo: boolean;
  gap: number;
  muted: boolean;
}
declare global {
  interface Window {
    nowPlaying: MusicEntry[];
    tails: number[];
  }
}

function listen() {
  window.nowPlaying = [];
  window.tails = [];
  Math.random = () => 0.98;
  const proto = AudioBufferSourceNode.prototype;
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
        window.nowPlaying.push({
          frames: audio.length,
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
async function played(page: Page) {
  return page.evaluate(() => window.nowPlaying);
}
async function verifyLoop(page: Page, frames: number) {
  await expect
    .poll(async () => (await played(page)).at(-1)?.frames)
    .toBe(frames);
  expect((await played(page)).at(-1)).toEqual({
    frames,
    rate: 44100,
    gap: 0,
    stereo: true,
    muted: true,
    loop: frames / 44100,
    seconds: frames / 44100,
  });
}
async function turn(page: Page, flag?: string) {
  if (flag) await forceNext(page, flag);
  await page.click("#lowerPanel");
  for (const key of "123") await page.keyboard.press(key);
}
test.beforeEach(async ({ page }) => {
  await page.addInitScript(listen);
  await page.goto("/");
  await page.click("#menu");
  await page.selectOption("#moviesMode", "off");
  await page.click("#ok");
});

test("CZと超は曲をつなぎ、上位CZのレバーで和楽器に切り替える", async ({
  page,
}) => {
  await turn(page, "cz");
  await expect(page.locator("#suspense")).toBeVisible();
  await expect.poll(async () => (await played(page)).length).toBe(1);
  await turn(page);
  await verifyLoop(page, 1881600);
  const once = await played(page);
  await turn(page, "high");
  await turn(page);
  await turn(page, "extra");
  await expect(page.locator("#suspense")).toBeVisible();
  expect(await played(page)).toEqual(once);
  await turn(page);
  await verifyLoop(page, 1638814);
  const wagakki = await played(page);
  await turn(page, "bell");
  await turn(page, "replay");
  expect(await played(page)).toEqual(wagakki);
  const tails = await page.evaluate(() => window.tails);
  expect(tails).toHaveLength(2);
  for (const t of tails) expect(t).toBeCloseTo(0.25, 1);
});
test("プロローグからAT、ボーナスは別曲で流し、手動選択からの復帰も可能", async ({
  page,
}) => {
  await forceDetails(page, "at", { phase: "opening", left: "1" });
  await turn(page);
  await turn(page, "bell");
  await expect
    .poll(async () => (await played(page)).at(-1)?.seconds)
    .toBeCloseTo(3840 / 168, 0);
  await turn(page, "miss");
  await verifyLoop(page, 2716750);
  await page.click("#menu");
  await page.selectOption("#setlist", "upper");
  await expect
    .poll(async () => (await played(page)).at(-1)?.seconds)
    .toBeCloseTo(20, 0);
  await page.selectOption("#setlist", "auto");
  await page.click("#ok");
  await verifyLoop(page, 2716750);
  const at = await played(page);
  await turn(page, "bonus");
  await expect(page.locator("#suspense")).toBeVisible();
  expect(await played(page)).toEqual(at);
  await turn(page);
  await expect
    .poll(async () => (await played(page)).at(-1)?.seconds)
    .toBeCloseTo(3840 / 180, 0);
});

test("通信失敗後は元のCZ曲で続け、各停止で再取得せず、復帰時に指定曲へ戻る", async ({
  page,
}) => {
  let requests = 0;
  await page.route(/\.score(?:[?#]|$)/, async (route) => {
    requests++;
    if (requests === 1) await route.abort();
    else await route.continue();
  });
  await turn(page, "cz");
  await turn(page);
  await expect
    .poll(async () => (await played(page)).at(-1)?.seconds)
    .toBeCloseTo(3840 / 150, 0);
  await turn(page, "miss");
  expect(requests).toBe(1);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await turn(page, "miss");
  await verifyLoop(page, 1881600);
  expect(requests).toBe(2);
});
