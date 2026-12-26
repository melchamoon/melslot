import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium, type Browser, type Page } from "@playwright/test";
import type { Quality } from "../../src/picture-quality.ts";
import { sealRecord } from "../../src/save-codec.ts";
import { key } from "../../src/storage.ts";
import { calibrate, phone, type PhoneId, phones } from "./device.ts";
import {
  benchmark,
  describeGpu,
  markLoading,
  measureRefresh,
  play,
  repeatable,
  replayDrawings,
  type Drawing,
} from "./page.ts";
import { assemblies, type Assembly } from "./layers.ts";
import type { Scene } from "./scenes.ts";
import type { TraceEvent } from "./trace.ts";

export interface Machine {
  browser: string;
  /** The graphics chip, and whether its time can be measured. */
  gpu: { renderer: string; timed: boolean };
  /** Milliseconds between refreshes: the middle and the slow end. */
  refresh: number[];
  cpu: { own: number; reached: number; rate: number };
  /** Older recordings only knew the first phone and high quality. */
  phone?: PhoneId;
  quality?: Quality;
}
export interface Recording {
  events: TraceEvent[];
  finished: boolean;
  errors: string[];
}

const { viewport, scale } = phone;

const { PERF_BROWSER, PERF_FLAGS = "" } = process.env;
export function openBrowser() {
  return chromium.launch({
    channel: PERF_BROWSER === "headless-shell" ? undefined : "chrome",
    headless: true,
    args: [
      "--mute-audio",
      "--disable-audio-output",
      "--autoplay-policy=no-user-gesture-required",
      "--enable-gpu",
      "--ignore-gpu-blocklist",
      // Without this the compositor assembles the page at a scale of 1.
      `--force-device-scale-factor=${scale}`,
      ...PERF_FLAGS.split(/\s+/).filter(Boolean),
    ],
  });
}
async function openPage(browser: Browser) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: scale,
    isMobile: true,
    hasTouch: true,
  });
  return context.newPage();
}
export async function slowDown(page: Page, rate: number) {
  const session = await page.context().newCDPSession(page);
  await session.send("Emulation.setCPUThrottlingRate", { rate });
}

export async function measureMachine(
  browser: Browser,
  id: PhoneId = "mid",
): Promise<Machine> {
  const page = await openPage(browser);
  const gpu = await page.evaluate(describeGpu);
  const steps = await page.evaluate(measureRefresh);
  const session = await page.context().newCDPSession(page);
  const cpu = await calibrate(async (rate) => {
    await session.send("Emulation.setCPUThrottlingRate", { rate });
    return page.evaluate(benchmark, 1000);
  }, phones[id]);
  await page.context().close();
  return {
    browser: browser.version(),
    gpu,
    refresh: steps,
    cpu,
    phone: id,
  };
}

const timing = [
  "devtools.timeline",
  "disabled-by-default-devtools.timeline",
  "disabled-by-default-devtools.timeline.frame",
  "disabled-by-default-v8.cpu_profiler",
  "blink.user_timing",
  "blink.animations",
  "toplevel",
  "viz",
  "gpu",
];
/** What is on every layer. Too heavy to record while timing. */
const contents = [
  "blink.user_timing",
  "disabled-by-default-viz.quads",
  "disabled-by-default-cc.debug.quads",
];

async function traced(
  browser: Browser,
  includedCategories: string[],
  run: () => Promise<unknown>,
) {
  const session = await browser.newBrowserCDPSession();
  await session.send("Tracing.start", {
    transferMode: "ReturnAsStream",
    traceConfig: {
      recordMode: "recordAsMuchAsPossible",
      traceBufferSizeInKb: 600000,
      includedCategories,
      excludedCategories: ["*"],
    },
  });
  await run();
  const complete = new Promise<{ stream?: string }>((resolve) =>
    session.once("Tracing.tracingComplete", resolve),
  );
  await session.send("Tracing.end");
  const { stream } = await complete;
  if (!stream) throw Error("トレースを受け取れませんでした");
  const received: string[] = [];
  for (let eof = false; !eof;) {
    const chunk = await session.send("IO.read", { handle: stream });
    received.push(chunk.data);
    ({ eof } = chunk);
  }
  await session.detach();
  const { traceEvents }: { traceEvents: TraceEvent[] } = JSON.parse(
    received.join(""),
  );
  return traceEvents;
}

/** Where the game is served, and the quality chosen in its settings. */
export interface Place {
  url: string;
  quality?: Quality;
}
/** Prepares a page that already holds the save of the scene. */
export async function openScene(
  browser: Browser,
  scene: Scene,
  { url, quality = "high" }: Place,
) {
  const page = await openPage(browser);
  const errors: string[] = [];
  page.on("pageerror", ({ message }) => errors.push(message));
  await page.addInitScript(repeatable, 7);
  const { s, debug } = scene.seed();
  const save = { s, debug, sound: true, levels: {}, quality };
  await page.addInitScript(([name, data]) => localStorage.setItem(name, data), [
    key,
    sealRecord(JSON.stringify(save), "save", true),
  ] as const);
  if (scene.cold) await page.addInitScript(markLoading);
  const load = async () => {
    await page.goto(url);
    await page.locator("#startupLoading").waitFor({ state: "detached" });
  };
  const { levers, look = 1100, rest, buttons } = scene;
  const start = () =>
    page.evaluate(play, { levers, look, rest, buttons, limit: 160000 });
  return { page, errors, load, start };
}
/** The titles are prepared in the idle time after loading. */
export const idle = 6000;

/** Plays a scene with the main thread slowed down to the phone. */
export async function recordTiming(
  browser: Browser,
  scene: Scene,
  { rate, ...place }: Place & { rate: number },
): Promise<Recording> {
  const { page, errors, load, start } = await openScene(browser, scene, place);
  if (!scene.cold) {
    await load();
    await page.waitForTimeout(idle);
  }
  await slowDown(page, rate);
  let finished = false;
  const events = await traced(browser, timing, async () => {
    if (scene.cold) await load();
    ({ finished } = await start());
  });
  await page.context().close();
  return { events, finished, errors };
}

export interface Sampled {
  /** When each press was made, on the clock of the page. */
  presses: { action: string; at: number }[];
  frames: (Assembly & { at: number })[];
  /** All canvases at one moment. */
  drawings: Drawing[][];
}
/**
 * Plays a scene again to see what the compositor puts together and what the
 * graphics chip draws. Both would disturb the timing.
 */
export async function recordLayers(
  browser: Browser,
  scene: Scene,
  {
    pictures,
    moments = 1,
    ...place
  }: Place & {
    pictures: string;
    /** How often the canvases are timed for each look at the layers. */
    moments?: number;
  },
): Promise<Sampled> {
  const { page, load, start } = await openScene(browser, scene, place);
  await page.addInitScript(replayDrawings);
  await load();
  await page.waitForTimeout(idle);
  const frames: Sampled["frames"] = [];
  const drawings: Sampled["drawings"] = [];
  const state = { playing: true };
  // One moment of layers takes megabytes, so look at one now and then.
  const watch = async () => {
    while (state.playing) {
      const events = await traced(browser, contents, async () => {
        await page.evaluate(() => performance.mark("clock"));
        await page.waitForTimeout(120);
      });
      const found = assemblies(events);
      frames.push(...found);
      const at = String(Math.round(found.at(-1)?.at ?? 0)).padStart(6, "0");
      const picture = await page.screenshot({
        type: "jpeg",
        quality: 60,
        scale: "css",
      });
      await writeFile(join(pictures, `${scene.id}-${at}.jpg`), picture);
      for (let i = 0; i < moments && state.playing; i++)
        drawings.push(await page.evaluate(() => window.timeDrawings!()));
    }
  };
  await Promise.all([start().finally(() => (state.playing = false)), watch()]);
  const presses = await page.evaluate(() =>
    performance
      .getEntriesByType("mark")
      .filter(({ name }) => name.startsWith("input:"))
      .map(({ name, startTime }) => ({
        action: name.slice("input:".length),
        at: startTime,
      })),
  );
  await page.context().close();
  return { presses, frames, drawings };
}
