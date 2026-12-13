import type { Page } from "@playwright/test";
import { expect } from "./fixtures.ts";

declare global {
  interface Window {
    cabinetAudio: {
      loaded: number[];
      music: number[];
      bonusLoops: number;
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
    music: [] as number[],
    bonusLoops: 0,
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
      if (node.loop && node.buffer) {
        audio.music.push(node.buffer.length);
        if (
          node.buffer.numberOfChannels === 2 &&
          node.buffer.sampleRate === 44100 &&
          Math.abs(node.loopEnd - 180.82) < 0.15
        )
          audio.bonusLoops++;
      }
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
  // A real opening walk, entirely offline. Replay, no direct award,
  // 16 games in the park and an ordinary exit. No developer controls.
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.evaluate(() => {
    const draws = [0.18, 0.99, 0.18, 0.99];
    Math.random = () => draws.shift() ?? 0.99;
  });
  const read = () => page.evaluate(() => window.cabinetAudio);
  await expect.poll(async () => (await read()).loaded.length).toBe(7);
  const before = await read();
  for (const seconds of [0.888, 0.966, 1.279, 1.523, 3.97, 4.465, 4.726]) {
    expect(before.loaded.some((n) => Math.abs(n - seconds) < 0.07)).toBe(true);
  }
  expect(before.boosts).toBe(0);
  for (let game = 1; game <= 16; game++) {
    await page.keyboard.press("Space");
    if (game === 1) {
      await expect(page.locator("#stage")).toHaveText("夜の公園ステージ");
      await page.locator(".lcd").evaluate(async (lcd) => {
        const art = new Image();
        const url = getComputedStyle(lcd).backgroundImage;
        art.src = url.slice(5, -2);
        await art.decode();
      });
    }
    for (const key of "123") await page.keyboard.press(key);
  }
  await expect(page.locator("#count")).toHaveText("16 G");
  // Cherry, no direct hit, qualify for the room, 20 games, no early practice.
  await page.evaluate(() => {
    const draws = [0.009, 0.99, 0.2, 0.3, 0.9];
    Math.random = () => draws.shift() ?? 0.99;
  });
  for (let game = 0; game < 2; game++) {
    await page.click("#lowerPanel");
    await expect(page.locator(".lyric")).toBeVisible();
    for (const key of "123") await page.keyboard.press(key);
    expect((await read()).boosts).toBe(0);
  }
  await page.click("#lowerPanel");
  await expect(page.locator("#stage")).toHaveText("楽屋ステージ");
  await expect.poll(async () => (await read()).boosts).toBe(1);
  expect((await read()).muted).toBe(true);
  for (const key of "123") await page.keyboard.press(key);
  await page.evaluate(() => {
    Math.random = () => 0.001;
  });
  // A strong draw while boosted enters practice. The next lever
  // plays the embedded production score even with networking disabled.
  await page.click("#menu");
  await page.selectOption("#moviesMode", "off");
  await page.click("#ok");
  await page.click("#lowerPanel");
  for (const key of "123") await page.keyboard.press(key);
  await page.click("#lowerPanel");
  await expect.poll(async () => (await read()).music.at(-1)).toBe(1451521);
}

// The natural middle cherry has paid out. The award itself is disclosed on
// the next lever. Its film now plays behind the card with all reels active.
export async function expectOfflineAward(page: Page) {
  await expect(page.locator("#suspense")).toBeVisible();
  await expect(page.locator("#hits")).toHaveText("0");
  await expect(page.locator("#coins")).toHaveText("499");
  await page.reload();
  await expect(page.locator("#suspense")).toBeVisible();
  await page.click("#lowerPanel");
  await expect(page.locator(".frame")).toHaveAttribute("data-reveal", "align");
  await page.click("#lowerPanel");
  const award = page.locator("#awardArt");
  await expect(award).toHaveAttribute("data-kind", "legend");
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(award.locator("video")).toHaveAttribute("src", /.+/);
  await page.waitForFunction(() => {
    const video = document.querySelector<HTMLVideoElement>("#awardArt video");
    return video && video.currentTime > 0.1;
  });
  await page.reload();
  await expect(page.locator("#hits")).toHaveText("1");
  await expect(page.locator("#coins")).toHaveText("496");
  await expect(page.locator(".spinning")).toHaveCount(3);
  // Even after restoring a win offline the notice stays silent. Only the
  // following lever starts the full stereo recording, never the short fallback.
  const loops = () => page.evaluate(() => window.cabinetAudio.bonusLoops);
  for (const key of "123") await page.keyboard.press(key);
  await expect(page.locator(".spinning")).toHaveCount(0);
  expect(await loops()).toBe(0);
  await page.click("#lowerPanel");
  await expect.poll(loops, { timeout: 10000 }).toBe(1);
}
