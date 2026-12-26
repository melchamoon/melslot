import { lengths } from "../src/engine/parody-lengths.ts";
import { sealRecord } from "../src/save-codec.ts";
import { observeTakes, playLog, readyTakes } from "./takes.ts";
import { cues } from "../src/sample-bank.ts";
import { reelWait } from "../src/reel-wait.ts";
import { liveJudgeReady } from "./award-state.ts";
import { checkSong, listen, played } from "./music-loop.ts";
import { expectChimes, observeChimes, readyChimes } from "./chimes.ts";
import { aimReel } from "./aim-reel.ts";
import { finishReveal } from "./award-controls.ts";
import type { Page } from "@playwright/test";
import { expect } from "./fixtures.ts";
import { flightView } from "./sky-stage.ts";

declare global {
  interface Window {
    cabinetAudio: {
      loaded: number[];
      music: number[];
      boosts: number;
      jackpots: number;
      reelStops: number;
      muted: boolean;
    };
  }
}

// In a real offline production build we have no debug flags or module access.
// Observe the decoder, then the sound of a normal high state transition.
export async function observeBank(page: Page) {
  await observeTakes(page);
  await page.addInitScript(recordBank);
  await listen(page);
}
function recordBank() {
  const audio: Window["cabinetAudio"] = (window.cabinetAudio = {
    loaded: [] as number[],
    music: [] as number[],
    boosts: 0,
    jackpots: 0,
    reelStops: 0,
    muted: true,
  });
  const ctx = OfflineAudioContext.prototype;
  // The first stop is ready synchronously, including after a mid-spin reload.
  // Verify both PCM channels after the game has filled them in this task.
  ctx.createBuffer = new Proxy(Reflect.get(ctx, "createBuffer"), {
    apply(fn, context: OfflineAudioContext, args: [number, number, number]) {
      const buffer: AudioBuffer = Reflect.apply(fn, context, args);
      if (
        buffer.numberOfChannels === 2 &&
        buffer.length === 88200 &&
        buffer.sampleRate === 44100
      )
        queueMicrotask(() => {
          if (
            [0, 1].every((i) =>
              buffer.getChannelData(i).some((v) => Math.abs(v) > 0.5),
            )
          )
            audio.loaded.push(buffer.duration);
        });
      return buffer;
    },
  });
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
      if (
        !node.loop &&
        node.buffer?.duration === 10 &&
        window.takes.name(node.buffer) === "jackpot"
      )
        audio.jackpots++;
      if (!node.loop && window.takes.name(node.buffer) === "reelStop")
        audio.reelStops++;
      if (node.loop && node.buffer) {
        audio.music.push(node.buffer.length);
      }
      if (node.buffer && window.takes.name(node.buffer) === "power") {
        audio.boosts++;
        const output = node.context.destination;
        audio.muted = output instanceof GainNode && output.gain.value === 0;
      }
      return Reflect.apply(start, node, args);
    },
  });
}

// The packaged game has no way to cut the wait between two games. The reels
// ignore every press until they turn.
const turning = (page: Page) =>
  expect(page.locator(".spinning")).toHaveCount(3, {
    timeout: reelWait + 3000,
  });

export async function expectBank(page: Page) {
  // A real opening, entirely offline. Replay, 16 games at a daily place that
  // hide the park visit, and an ordinary exit. No developer controls.
  await page.addInitScript(observeChimes);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.evaluate(() => {
    const draws = [0.18, 0.18, 0.99];
    Math.random = () => draws.shift() ?? 0.99;
  });
  const read = () => page.evaluate(() => window.cabinetAudio);
  await expect.poll(async () => (await read()).loaded.length).toBe(cues.length);
  await readyTakes(page);
  const decoded = await page.evaluate(() => window.takes.decoded);
  const expectStereo = (key: string, seconds: number) => {
    expect(decoded).toHaveProperty([key, "rate"], 44100);
    expect(decoded).toHaveProperty([key, "channels"], 2);
    // The encoder can add a few milliseconds of silence.
    const length = Object.entries(decoded).find(([id]) => id === key)?.[1];
    expect(length?.seconds, key).toBeCloseTo(seconds, 1);
  };
  for (const [key, seconds] of Object.entries({
    rise: 4,
    stEntry: 7,
    jackpot: 10,
    rapidStop: 4,
    bonusTitle: 5,
    buildUp: 4,
    hotCut: 5,
    mechanism: 10,
    jackpotHit: 6,
    sirenHigh: 7,
  })) {
    expectStereo(key, seconds);
  }
  for (const key of cues)
    if (key.startsWith("overlay"))
      expectStereo(key, key.startsWith("overlayIntro") ? 2 : 5);
  for (const absent of ["suspense", "sirenLow", "tremor", "impact"])
    expect(decoded).not.toHaveProperty(absent);
  await readyChimes(page);
  const before = await read();
  expect(before.loaded[0]).toBe(2);
  for (const seconds of [1.279, 3.97, 4.726]) {
    expect(
      before.loaded.some((n) => n !== 4 && Math.abs(n - seconds) < 0.07),
    ).toBe(true);
  }
  for (const [seconds, total] of [
    [2, 9],
    [4, 3],
    [5, 11],
    [6, 1],
    [7, 2],
    [10, 2],
  ])
    expect(
      before.loaded.filter((n) => Math.abs(n - seconds) < 0.011),
      seconds + "秒の音",
    ).toHaveLength(total);
  expect(before.loaded.some((n) => Math.abs(n - 4.465) < 0.07)).toBe(false);
  expect(before.boosts).toBe(0);
  for (let game = 1; game <= 16; game++) {
    await page.keyboard.press("Space");
    if (game === 1) {
      await expect(page.locator("#stage")).not.toHaveText("夜の公園");
      await page.locator(".lcd").evaluate(async (lcd) => {
        const art = new Image();
        const url = getComputedStyle(lcd).backgroundImage;
        art.src = url.slice(5, -2);
        await art.decode();
      });
    }
    await turning(page);
    for (const key of "123") await page.keyboard.press(key);
  }
  await expect(page.locator("#count")).toHaveText("16 G");
  // Cherry, qualify for the room, 20 games, no early practice, no direct hit.
  await page.evaluate(() => {
    // The games above may have paid a replay. Count from here.
    window.chimes.played.length = window.chimes.beforeAttack.length = 0;
    const draws = [0.009, 0.2, 0.3, 0.9, 0.99];
    Math.random = () => draws.shift() ?? 0.99;
  });
  for (let game = 0; game < 2; game++) {
    await page.click("#lowerPanel");
    await expect(page.locator(".lyric")).toBeVisible();
    // The cherry cue requires a winning stop, which depends on reel angle.
    await turning(page);
    await aimReel(page, 0);
    for (const key of "23") await page.keyboard.press(key);
    expect((await read()).boosts).toBe(0);
    await expectChimes(page, "cherry");
  }
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.click("#lowerPanel");
  await expect(page.locator("#stage")).toHaveText("秘密の特訓場");
  await expect.poll(async () => (await read()).boosts).toBe(1);
  expect((await read()).muted).toBe(true);
  await turning(page);
  for (const key of "123") await page.keyboard.press(key);
  await page.evaluate(() => {
    Math.random = () => 0.005;
  });
  // A cherry while boosted enters practice. The draw is too high to win the
  // live directly, which would skip the practice. The next lever
  // plays the embedded production score even with networking disabled.
  await page.click("#menu");
  await page.click("#ok");
  await page.click("#lowerPanel");
  await turning(page);
  for (const key of "123") await page.keyboard.press(key);
  await page.click("#lowerPanel");
  await expect.poll(async () => (await read()).music.at(-1)).toBe(1451521);
}

// The natural middle cherry has paid out. The stage parody, the
// confirmation and LIVE JUDGE precede the lever that announces DUAL DRIVE.
export async function expectOfflineAward(page: Page) {
  await expect(page.locator("#coins")).toHaveText("512");
  await page.evaluate(() => {
    Math.random = () => 0.99;
  });
  const canvas = page.locator("#parody");
  await expect(canvas).toBeVisible();
  const id = await canvas.getAttribute("data-id");
  const total = Object.entries(lengths).find(([key]) => key === id)?.[1];
  if (!total) throw Error("unknown parody " + id);
  for (let i = 2; i <= total; i++) {
    await expect(page.locator("#lowerPanel")).toHaveAttribute(
      "data-action",
      /^(start|replay)$/,
      { timeout: 12000 },
    );
    await page.click("#lowerPanel");
    await turning(page);
    await expect(canvas).toHaveAttribute("data-turn", String(i));
    for (const key of "123") await page.keyboard.press(key);
    await expect(page.locator(".spinning")).toHaveCount(0);
  }
  await expect(page.locator("#suspense")).toBeHidden();
  await expect(page.locator("#hits")).toHaveText("0");
  const balance = 512 - 3 * (total - 1);
  await expect(page.locator("#coins")).toHaveText(String(balance));
  await page.reload();
  await expect(canvas).toHaveAttribute("data-turn", String(total));
  await page.click("#lowerPanel");
  await expect(page.locator(".frame")).toHaveAttribute("data-reveal", "align");
  const counts = () => page.evaluate(() => window.cabinetAudio);
  await expect.poll(async () => (await counts()).jackpots).toBe(1);
  // The reverse spin alone takes 4.63 of the 5 seconds an expect waits.
  await finishReveal(page);
  // A picture that is still loading at the lever dresses the card only now.
  const award = page.locator("#awardArt");
  await expect(award).toHaveAttribute("data-kind", "legend");
  await expect(award).toHaveAttribute("data-confirmed", "");
  await expect(award.locator("video")).toHaveCount(0);
  const sirens = async () =>
    (await playLog(page)).filter((hit) => hit.key === "sirenHigh");
  expect(await sirens()).toEqual([]);
  expect((await counts()).jackpots).toBe(1);
  await page.reload();
  await expect(page.locator("#hits")).toHaveText("1");
  await expect(page.locator("#coins")).toHaveText(String(balance - 3));
  await expect(page.locator(".spinning")).toHaveCount(3);
  // Let all three stops arrive together even on a cold offline reload.
  for (const key of "123") await page.keyboard.press(key);
  await expect(page.locator(".spinning")).toHaveCount(0);
  await expect.poll(counts).toMatchObject({
    jackpots: 0,
    reelStops: 3,
  });
  const bonusLoops = async () =>
    (await played(page)).filter((e) => e.seconds > 100);
  expect(await bonusLoops()).toEqual([]);
  await readyTakes(page);
  expect(await sirens()).toEqual([]);
  await page.evaluate(() => {
    Math.random = () => 0.99;
  });
  const judge = page.locator("#judgeView");
  await page.click("#lowerPanel");
  await expect(judge).toHaveAttribute("data-step", "ready");
  expect(await sirens()).toEqual([]);
  expect(await bonusLoops()).toEqual([]);
  await page.click("#lowerPanel");
  await expect(page.locator("#driveEntry")).toHaveCount(0, { timeout: 8000 });
  await checkSong(page, "driveBonus");
  await expect(page.locator(flightView)).toBeVisible();
  await expect(page.locator(".lcd video:not([hidden])")).toHaveCount(0);
  expect(await sirens()).toHaveLength(1);
  expect(await bonusLoops()).toHaveLength(1);
  expect((await counts()).jackpots).toBe(0);
  await expect(page.locator(".spinning")).toHaveCount(0);
}

// Import a real decision checkpoint through the public UI, then let the
// offline game draw the red single. This exercises the packaged audio, not
// the debug menu or a synthetic audio buffer.
export async function expectOfflineSingle(page: Page) {
  const s = liveJudgeReady(0.98, true);
  expect(s.judge?.step).toBe("ready");
  await page.click("#data");
  await page.click("#transfer");
  await page.setInputFiles("#saveFile", {
    name: "judge.melslot",
    mimeType: "application/json",
    buffer: Buffer.from(
      sealRecord(
        JSON.stringify({ s, sound: true, levels: {} }),
        "transfer",
        false,
      ),
    ),
  });
  const confirm = page.locator("#confirmImport");
  await expect(confirm).toBeVisible();
  await confirm.click();
  await expect(page.locator("#judgeView")).toHaveAttribute(
    "data-step",
    "ready",
  );
  await page.evaluate(() => {
    Math.random = () => 0.98;
  });
  await page.click("#lowerPanel");
  await expect(page.locator("#judgeView")).toHaveAttribute(
    "data-kind",
    "bonus",
  );
  await checkSong(page, "singleBonus");
}
