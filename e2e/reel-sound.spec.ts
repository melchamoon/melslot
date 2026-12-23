import type { Page } from "@playwright/test";
import { expectedGain, observeTakes } from "./takes.ts";
import {
  bonusUnlock,
  flowerLanding,
  flowerUnlock,
  plateEnd,
} from "./reveal-times.ts";
import { initial } from "../src/engine/game.ts";
import { forceNext } from "./debug.ts";
import { test, expect } from "./fixtures.ts";

type Clip = "strike" | "jackpot" | "encore";
interface Fade {
  from: [number, number][];
  to: [number, number][];
  stops: { at: number; onLever: boolean }[];
}
interface SoundLog {
  fade: Fade;
  clock?: { start: number; now: number; state: AudioContextState };
  played: Clip[];
  playing: Clip[];
  drums: number[];
  muted: boolean;
}
declare global {
  interface Window {
    reelCues: () => SoundLog;
  }
}

// Observe the decoded stereo buffers. Music loops and other samples cannot
// count as reel hits. The muted test destination remains in the graph.
function listen() {
  Math.random = () => 0.98;
  const playing = new Map<AudioBufferSourceNode, Clip>();
  const played: Clip[] = [],
    drums: number[] = [];
  let muted = true;
  const samples = AudioBufferSourceNode.prototype;
  const buses = new WeakMap<AudioBufferSourceNode, AudioParam>();
  let jackpot: AudioBufferSourceNode | undefined;
  let gain: AudioParam | undefined;
  let leverKey: KeyboardEvent | undefined;
  let started = 0;
  const fade: Fade = { from: [], to: [], stops: [] };
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.code === "Space") leverKey = event;
    },
    true,
  );
  samples.connect = new Proxy(Reflect.get(samples, "connect"), {
    apply(fn, node: AudioBufferSourceNode, args: [AudioNode]) {
      const result = Reflect.apply(fn, node, args);
      if (args[0] instanceof GainNode) buses.set(node, args[0].gain);
      return result;
    },
  });
  samples.stop = new Proxy(Reflect.get(samples, "stop"), {
    apply(fn, node: AudioBufferSourceNode, args: number[]) {
      const result = Reflect.apply(fn, node, args);
      if (node === jackpot)
        fade.stops.push({ at: args[0], onLever: !!leverKey?.eventPhase });
      return result;
    },
  });
  samples.start = new Proxy(Reflect.get(samples, "start"), {
    apply(start, node: AudioBufferSourceNode, args: number[]) {
      const b = node.buffer;
      if (
        b &&
        !node.loop &&
        b.numberOfChannels === 2 &&
        b.sampleRate === 44100
      ) {
        const clip =
          window.takes.name(b) === "reelStop"
            ? "strike"
            : b.length === 308700 && window.takes.name(b) === "stEntry"
              ? "encore"
              : b.length === 441000 && window.takes.name(b) === "jackpot"
                ? "jackpot"
                : null;
        if (clip) {
          if (clip === "jackpot") {
            jackpot = node;
            gain = buses.get(node);
            started = node.context.currentTime;
          }
          playing.set(node, clip);
          played.push(clip);
          node.addEventListener("ended", () => playing.delete(node));
          const output = node.context.destination;
          muted &&= output instanceof GainNode && output.gain.value === 0;
        }
      }
      return Reflect.apply(start, node, args);
    },
  });
  const params = AudioParam.prototype;
  params.setValueAtTime = new Proxy(Reflect.get(params, "setValueAtTime"), {
    apply(fn, param: AudioParam, args: number[]) {
      if (param === gain) fade.from.push([args[0], args[1]]);
      if ([185, 240, 3170].includes(args[0])) drums.push(args[0]);
      return Reflect.apply(fn, param, args);
    },
  });
  params.linearRampToValueAtTime = new Proxy(
    Reflect.get(params, "linearRampToValueAtTime"),
    {
      apply(fn, param: AudioParam, args: number[]) {
        const result = Reflect.apply(fn, param, args);
        if (param === gain) fade.to.push([args[0], args[1]]);
        return result;
      },
    },
  );
  window.reelCues = () => ({
    fade,
    clock: jackpot && {
      start: started,
      now: jackpot.context.currentTime,
      state: jackpot.context.state,
    },
    played,
    playing: [...playing.values()],
    drums,
    muted,
  });
}
const read = (page: Page) => page.evaluate(() => window.reelCues());
const lever = (page: Page) => page.keyboard.press("Space");
const tally = (page: Page) =>
  expect.poll(async () => (await read(page)).played);
async function stop(page: Page, keys = "123") {
  for (const key of keys) await page.keyboard.press(key);
}

test.beforeEach(async ({ page }) => {
  await observeTakes(page);
  await page.addInitScript(listen);
  await page.goto("/");
});

test("三つの停止は有効入力ごとに専用音が一回。空振り・同じリール・復帰で繰り返さない", async ({
  page,
}) => {
  await stop(page, "1");
  await forceNext(page, "miss");
  await lever(page);
  await tally(page).toEqual([]);
  await stop(page, "33");
  await tally(page).toEqual(["strike"]);
  await expect(page.locator(".spinning")).toHaveCount(2);
  await page.getByLabel("左リール停止").click();
  await tally(page).toEqual(["strike", "strike"]);
  await page.locator(".reel").nth(1).click();
  await stop(page, "132");
  await tally(page).toEqual(["strike", "strike", "strike"]);
  expect(await read(page)).toMatchObject({ drums: [], muted: true });
  await forceNext(page, "miss");
  await lever(page);
  await stop(page, "1");
  await page.reload();
  await expect(page.locator(".spinning")).toHaveCount(2);
  await stop(page, "1");
  await tally(page).toEqual([]);
  await stop(page, "32");
  await tally(page).toEqual(["strike", "strike"]);
  expect((await read(page)).drums).toEqual([]);
});

async function beforeEncore(page: Page, upper: boolean) {
  const s = {
    ...initial(),
    mode: "rush",
    games: 80,
    at: 1,
    phase: "main",
    left: 1,
    track: upper ? "guitar" : "drum",
    upper,
  };
  await page.evaluate((state) => {
    window.testSave.setItem(
      "melslot.v3",
      JSON.stringify({ s: state, sound: true, levels: {} }),
    );
  }, s);
  await page.reload();
  await page.keyboard.press("b");
  await lever(page);
  await stop(page);
  await page.keyboard.press("b");
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "start",
  );
  await tally(page).toEqual(["strike", "strike", "strike"]);
}

for (const upper of [false, true]) {
  test(
    (upper ? "上位" : "通常") +
      "アンコールの初回レバーだけで専用曲。BET・メニュー・保留・再読込では重ねない",
    async ({ page }) => {
      const epoch = Date.UTC(2026, 1, 1);
      await page.clock.install({ time: epoch });
      await page.clock.pauseAt(epoch + 60000);
      await beforeEncore(page, upper);
      await forceNext(page, "strong");
      await lever(page);
      const stage = page.locator("#stage");
      await expect(stage).toHaveText("アンコールRUSH");
      await tally(page).toEqual(["strike", "strike", "strike", "encore"]);
      await page.click("#menu");
      await page.click("#ok");
      await stop(page);
      await expect(page.locator('#stStory[data-step="v"]')).toBeVisible();
      await forceNext(page, "miss");
      await page.keyboard.press("b");
      await lever(page);
      await expect(page.locator(".frame[data-chance]")).toBeVisible();
      await expect(
        page.locator(".light-guide[data-tone=silver]"),
      ).toBeVisible();
      await page.clock.runFor(flowerLanding);
      await expect(page.locator(".frame")).toHaveAttribute(
        "data-glow",
        "silver",
      );
      await page.clock.runFor(plateEnd - flowerLanding);
      await expect(page.locator(".light-guide")).toHaveCount(0);
      await page.clock.runFor(flowerUnlock - plateEnd - 1);
      await expect(page.locator(".spinning")).toHaveCount(0);
      await page.clock.runFor(1);
      await expect(page.locator(".spinning")).toHaveCount(3);
      await tally(page).toEqual([
        "strike",
        "strike",
        "strike",
        "encore",
        "strike",
        "strike",
        "strike",
      ]);
      expect((await read(page)).muted).toBe(true);
      await stop(page, "1");
      await page.reload();
      await expect(page.locator(".spinning")).toHaveCount(2);
      await stop(page, "23");
      // The third stop of a charge strikes harder with a cue of its own.
      await tally(page).toEqual(["strike"]);
    },
  );
}

test("アンコール初回を消音したら停止も無音。解除後は次の有効操作だけ発音する", async ({
  page,
}) => {
  await beforeEncore(page, false);
  await page.click("#sound");
  await lever(page);
  await expect(page.locator("#stage")).toHaveText("アンコールRUSH");
  // The reels wait for the encore title.
  await expect(page.locator(".spinning")).toHaveCount(3);
  await stop(page, "1");
  await page.click("#sound");
  await tally(page).toEqual(["strike", "strike", "strike"]);
  await stop(page, "23");
  await page.keyboard.press("b");
  await lever(page);
  await tally(page).toEqual(Array(5).fill("strike"));
});

test("大当り音は初回の逆回転から。連打しても一度だけ流れ、次のレバーで消える", async ({
  page,
  browserName,
}) => {
  // Use the game clock for the 4.63s reveal, never the audio clock.
  const epoch = Date.UTC(2026, 1, 1);
  await page.clock.install({ time: epoch });
  await page.clock.pauseAt(epoch + 60000);
  await page.reload();
  await forceNext(page, "judge");
  await lever(page);
  await stop(page);
  await tally(page).toEqual(Array(3).fill("strike"));
  await forceNext(page, "miss");
  await lever(page);
  await expect(page.locator(".frame[data-jackpot]")).toHaveAttribute(
    "data-reveal",
    "align",
  );
  await tally(page).toEqual(["strike", "strike", "strike", "jackpot"]);
  await lever(page);
  await expect(page.locator(".light-guide")).toBeVisible();
  await page.clock.runFor(bonusUnlock - 1);
  const confirmed = page.locator("#awardArt[data-confirmed]");
  await expect(confirmed).toBeHidden();
  await page.clock.runFor(1);
  await expect(confirmed).toBeVisible();
  await stop(page);
  expect((await read(page)).playing).toContain("jackpot");
  await tally(page).toEqual([
    "strike",
    "strike",
    "strike",
    "jackpot",
    "strike",
    "strike",
    "strike",
  ]);
  const before = await read(page);
  expect(before.fade).toEqual({ from: [], to: [], stops: [] });
  await lever(page);
  await expect(page.locator(".spinning")).toHaveCount(3);
  const { played, fade, clock, muted } = await read(page);
  expect(muted).toBe(true);
  expect(played.filter((c) => c === "jackpot")).toHaveLength(1);
  expect(fade.from).toHaveLength(1);
  expect(fade.to).toHaveLength(1);
  expect(fade.stops).toHaveLength(1);
  const [[volume, from]] = fade.from;
  const [[zero, to]] = fade.to;
  const [stopped] = fade.stops;
  expect(volume).toBeCloseTo(expectedGain("jackpot"), 5);
  expect(zero).toBe(0);
  expect(to - from).toBeCloseTo(0.09, 5);
  expect(stopped.at - to).toBeCloseTo(0.001, 5);
  expect(stopped.onLever).toBe(true);
  expect(from).toBeGreaterThanOrEqual(before.clock!.now);
  expect(from).toBeLessThanOrEqual(clock!.now);
  // A headless Firefox without an audio device may accept stop() but
  // run no render quanta. Observe ended whenever its clock actually runs.
  if (browserName === "firefox" && clock && clock.now === clock.start) {
    test.info().annotations.push({
      type: "audio-clock",
      description: JSON.stringify({ clock, fade }),
    });
    return;
  }
  await expect
    .poll(async () => (await read(page)).playing)
    .not.toContain("jackpot");
});

for (const [phase, left, upper] of [
  ["intro", 20, false],
  ["main", 50, false],
  ["main", 50, true],
] as const) {
  test(
    (upper ? "上位" : "通常") +
      left +
      "Gの開演音は最初の有効レバーで一度。BET・再開と次のGでは鳴らさない",
    async ({ page }) => {
      const state = {
        ...initial(),
        mode: "rush",
        phase,
        left,
        upper,
        at: 1,
        games: 150,
      };
      await page.evaluate(
        (s) =>
          window.testSave.setItem(
            "melslot.v3",
            JSON.stringify({ s, sound: true, levels: {} }),
          ),
        state,
      );
      await page.reload();
      await page.keyboard.press("b");
      await tally(page).toEqual([]);
      await lever(page);
      await tally(page).toEqual(["encore"]);
      await expect(page.locator(".spinning")).toHaveCount(3);
      await stop(page, "1");
      await tally(page).toEqual(["encore", "strike"]);
      await page.reload();
      await stop(page, "23");
      await page.keyboard.press("b");
      await lever(page);
      await expect(page.locator(".spinning")).toHaveCount(3);
      await tally(page).toEqual(["strike", "strike"]);
      expect((await read(page)).muted).toBe(true);
    },
  );
}

test("LIVE JUDGEは確定の大当り音を1度だけ再生し、判定レバーの着地と各停止を区別する", async ({
  page,
}) => {
  await page.click("#menu");
  await page.click("#ok");
  await forceNext(page, "judge");
  await lever(page);
  await stop(page);
  const taps = ["strike", "strike", "strike"];
  await tally(page).toEqual(taps);
  await lever(page);
  await tally(page).toEqual([...taps, "jackpot"]);
  await expect(page.locator(".spinning")).toHaveCount(3, { timeout: 10000 });
  await stop(page);
  await lever(page);
  await expect(page.locator("#judgeView")).toHaveAttribute("data-step", "live");
  await stop(page, "3312");
  // LIVE JUDGE stops strike with the session accent, not the reel stop.
  const heard = [...taps, "jackpot", ...taps];
  await tally(page).toEqual(heard);
  await lever(page);
  await expect(page.locator("#judgeView")).toHaveAttribute(
    "data-step",
    "seven",
  );
  await tally(page).toEqual([...heard, "strike"]);
  await page.reload();
  await expect(page.locator("#judgeView")).toHaveAttribute(
    "data-step",
    "seven",
  );
  expect(await read(page)).toMatchObject({
    played: [],
    drums: [],
    muted: true,
  });
});
