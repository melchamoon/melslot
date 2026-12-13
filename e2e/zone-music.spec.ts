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
    readonly loopLevel: number | undefined;
    tails: number[];
  }
}

function listen() {
  window.nowPlaying = [];
  window.tails = [];
  Math.random = () => 0.98;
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
async function mix(page: Page, level: number) {
  await expect
    .poll(() => page.evaluate(() => window.loopLevel ?? -1))
    .toBeCloseTo(level, 4);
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
async function originalSong(page: Page) {
  await expect
    .poll(async () => (await played(page)).at(-1)?.seconds, { timeout: 9000 })
    .toBeCloseTo(180.82, 0);
  const playing = (await played(page)).at(-1)!;
  expect(playing).toMatchObject({ stereo: true, rate: 44100, muted: true });
  expect(playing.loop).toBe(playing.seconds);
  await mix(page, 0.69);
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

test("町と楽屋は同じ曲を8割で続け、楽曲メニューの試聴だけ元の音量に戻す", async ({
  page,
}) => {
  await forceDetails(page, "boost", { boostPhase: "first", boost: "1" });
  await turn(page);
  await mix(page, 0.8);
  const normal = await played(page);
  await turn(page, "miss");
  await turn(page, "miss");
  await expect(page.locator("#stage")).toHaveText("楽屋ステージ");
  await mix(page, 0.8);
  await turn(page, "miss");
  await expect(page.locator("#stage")).not.toHaveText("楽屋ステージ");
  await mix(page, 0.8);
  await page.click("#menu");
  await expect(page.locator("#music")).toHaveValue("36");
  await expect(page.locator("#fx")).toHaveValue("65");
  await page.click("#story");
  await page.click("#musicroom");
  await expect(page.locator('[data-track="normal"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await mix(page, 1);
  await page.keyboard.press("Escape");
  await mix(page, 0.8);
  expect(await played(page)).toEqual(normal);
});
test("CZと超は曲をつなぎ、上位CZのレバーで和楽器に切り替える", async ({
  page,
}) => {
  await turn(page, "cz");
  await expect(page.locator("#suspense")).toBeVisible();
  await expect.poll(async () => (await played(page)).length).toBe(1);
  await turn(page);
  await verifyLoop(page, 1881600);
  await mix(page, 0.82);
  const once = await played(page);
  await turn(page, "high");
  await turn(page);
  await turn(page, "extra");
  await expect(page.locator("#suspense")).toBeVisible();
  expect(await played(page)).toEqual(once);
  await turn(page);
  await verifyLoop(page, 1638814);
  await mix(page, 0.68);
  const wagakki = await played(page);
  await turn(page, "bell");
  await turn(page, "replay");
  expect(await played(page)).toEqual(wagakki);
  const tails = await page.evaluate(() => window.tails);
  expect(tails).toHaveLength(2);
  for (const t of tails) expect(t).toBeCloseTo(0.25, 1);
});
test("プロローグと通常ボーナスは原曲を流し、ATの自動・手動選曲を維持", async ({
  page,
}) => {
  await page.clock.install();
  await forceDetails(page, "at", { phase: "opening", left: "1" });
  await turn(page);
  await turn(page, "miss");
  await forceNext(page, "bell");
  await page.click("#lowerPanel");
  await originalSong(page);
  for (const key of "123") await page.keyboard.press(key);
  await turn(page, "miss");
  await page.clock.fastForward(5250);
  await verifyLoop(page, 2716750);
  await mix(page, 0.76);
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
  expect(await played(page)).toEqual(at);
  await turn(page, "miss");
  await originalSong(page);
  const heard = await played(page);
  await page.click("#menu");
  await page.selectOption("#setlist", "upper");
  await page.click("#ok");
  await turn(page, "replay");
  await turn(page, "bell");
  expect(await played(page)).toEqual(heard);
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

test("DUAL DRIVEの告知で先読みし、特化から払い出しまで全曲を一度だけ起動", async ({
  page,
}) => {
  let requests = 0;
  await page.route(/\.encore(?:[?#]|$)/, async (route) => {
    requests++;
    await route.continue();
  });
  await turn(page, "legend");
  await expect(page.locator("#suspense")).toBeVisible();
  expect(requests).toBe(0);
  await turn(page, "bell");
  await expect.poll(() => requests).toBe(1);
  expect((await played(page)).some((e) => e.seconds > 180)).toBe(false);
  await turn(page, "bell");
  await originalSong(page);
  const heard = await played(page);
  for (let i = 0; i < 6; i++) await turn(page, "bell");
  await expect(page.locator("#stage")).toHaveText("DUAL BONUS");
  expect(await played(page)).toEqual(heard);
  expect(requests).toBe(1);
});
test("ボーナス曲の通信失敗時は従来曲を保ち、online復帰で原曲を一度だけ再開", async ({
  page,
}) => {
  let requests = 0;
  await page.route(/\.encore(?:[?#]|$)/, async (route) => {
    if (++requests === 1) await route.abort();
    else await route.continue();
  });
  await turn(page, "bonus");
  await turn(page, "miss");
  await turn(page, "miss");
  await expect
    .poll(async () => (await played(page)).at(-1)?.seconds)
    .toBeCloseTo(3840 / 180, 0);
  await turn(page, "bell");
  expect(requests).toBe(1);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await turn(page, "miss");
  await originalSong(page);
  expect(requests).toBe(2);
});

test("夜の公園では会話や停止で曲を戻さず、再読込後も公園の最終停止まで続ける", async ({
  page,
}) => {
  await forceDetails(page, "park", {
    gate: "101",
    left: "4",
    destination: "practice",
    tone: "red",
  });
  await turn(page);
  await verifyLoop(page, 2194245);
  await mix(page, 0.68);
  const park = await played(page);
  await expect(page.locator("main")).toHaveCSS("--beat", 60000 / 82 + "ms");
  await turn(page, "miss");
  await page.click("#lowerPanel");
  await page.keyboard.press("2");
  expect(await played(page)).toEqual(park);
  await page.reload();
  await expect(page.locator("#stage")).toHaveText("夜の公園ステージ");
  await page.keyboard.press("1");
  await verifyLoop(page, 2194245);
  await mix(page, 0.68);
  const resumed = await played(page);
  await page.keyboard.press("3");
  await turn(page, "miss");
  await expect(page.locator("#stage")).toHaveText("夜の公園ステージ");
  expect(await played(page)).toEqual(resumed);
  await turn(page, "miss");
  await verifyLoop(page, 1451521);
  await mix(page, 0.74);
  await expect(page.locator("main")).toHaveAttribute("data-music", "chance");
});

test("公園で通信に失敗しても通常曲を重ねず、オンライン復帰で専用曲へ移る", async ({
  page,
}) => {
  let requests = 0;
  await page.route(/\.score(?:[?#]|$)/, async (route) => {
    if (++requests === 1) await route.abort();
    else await route.continue();
  });
  await turn(page);
  await expect
    .poll(async () => (await played(page)).at(-1)?.seconds)
    .toBeCloseTo(32, 0);
  await mix(page, 0.8);
  const fallback = await played(page);
  await turn(page);
  expect(await played(page)).toEqual(fallback);
  expect(requests).toBe(1);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await turn(page);
  await verifyLoop(page, 2194245);
  await mix(page, 0.68);
  expect(requests).toBe(2);
});
