import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium, type Browser, type Page } from "@playwright/test";
import { sealRecord } from "../../src/save-codec.ts";
import { key } from "../../src/storage.ts";
import { calibrate, phone, type GpuPoint } from "./device.ts";
import {
  benchmark,
  markLoading,
  measureGpu,
  measureRefresh,
  play,
  repeatable,
  watchGpu,
  type GpuFrame,
} from "./page.ts";
import type { Scene } from "./scenes.ts";
import type { TraceEvent } from "./trace.ts";

export interface Machine {
  browser: string;
  renderer: string;
  gpu: GpuPoint[];
  /** Milliseconds between refreshes: the middle and the slow end. */
  refresh: number[];
  cpu: { own: number; reached: number; rate: number };
}
export interface Recording {
  events: TraceEvent[];
  gpu: GpuFrame[];
  finished: boolean;
  errors: string[];
}

const { viewport, scale } = phone;

export function openBrowser() {
  return chromium.launch({
    channel: process.env.CHROME_PATH ? undefined : "chrome",
    executablePath: process.env.CHROME_PATH,
    headless: true,
    args: [
      "--mute-audio",
      "--disable-audio-output",
      "--autoplay-policy=no-user-gesture-required",
      "--ignore-gpu-blocklist",
      // Without this the compositor assembles the page at a scale of 1.
      `--force-device-scale-factor=${scale}`,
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
async function slowDown(page: Page, rate: number) {
  const session = await page.context().newCDPSession(page);
  await session.send("Emulation.setCPUThrottlingRate", { rate });
}

export async function measureMachine(browser: Browser): Promise<Machine> {
  const page = await openPage(browser);
  const { renderer, curve } = await page.evaluate(measureGpu);
  const steps = await page.evaluate(measureRefresh);
  const session = await page.context().newCDPSession(page);
  const cpu = await calibrate(async (rate) => {
    await session.send("Emulation.setCPUThrottlingRate", { rate });
    return page.evaluate(benchmark, 1000);
  });
  await page.context().close();
  return {
    browser: browser.version(),
    renderer,
    gpu: curve,
    refresh: steps,
    cpu,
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
  categories: string[],
  run: () => Promise<void>,
) {
  const session = await browser.newBrowserCDPSession();
  await session.send("Tracing.start", {
    transferMode: "ReturnAsStream",
    traceConfig: {
      recordMode: "recordAsMuchAsPossible",
      includedCategories: categories,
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
  const parts: string[] = [];
  for (let eof = false; !eof;) {
    const chunk = await session.send("IO.read", { handle: stream });
    parts.push(chunk.data);
    ({ eof } = chunk);
  }
  await session.detach();
  const { traceEvents }: { traceEvents: TraceEvent[] } = JSON.parse(
    parts.join(""),
  );
  return traceEvents;
}

async function takePictures(
  page: Page,
  name: string,
  state: { playing: boolean },
) {
  const start = Date.now();
  while (state.playing) {
    const picture = await page.screenshot({
      type: "jpeg",
      quality: 60,
      scale: "css",
    });
    const at = String(Date.now() - start).padStart(6, "0");
    await writeFile(`${name}-${at}.jpg`, picture);
    await page.waitForTimeout(900);
  }
}

interface Options {
  url: string;
  /** Slowdown of the main thread. */
  rate: number;
  /** Records the layers and pictures of the screen instead of the timing. */
  layers?: { pictures: string };
}
export async function record(
  browser: Browser,
  scene: Scene,
  { url, rate, layers }: Options,
): Promise<Recording> {
  const page = await openPage(browser);
  const errors: string[] = [];
  page.on("pageerror", ({ message }) => errors.push(message));
  await page.addInitScript(repeatable, 7);
  if (!layers) await page.addInitScript(watchGpu);
  if (scene.cold) await page.addInitScript(markLoading);
  const { s, debug } = scene.seed();
  const save = { s, debug, sound: true, levels: {}, quality: "high" };
  await page.addInitScript(([name, data]) => localStorage.setItem(name, data), [
    key,
    sealRecord(JSON.stringify(save), "save", true),
  ] as const);
  const open = async () => {
    await page.goto(url);
    await page.locator("#startupLoading").waitFor({ state: "detached" });
  };
  if (!scene.cold) {
    await open();
    // The titles are prepared in the idle time after loading.
    await page.waitForTimeout(6000);
  }
  await slowDown(page, rate);
  let finished = false;
  const events = await traced(browser, layers ? contents : timing, async () => {
    if (scene.cold) await open();
    const playing = page.evaluate(play, {
      levers: scene.levers,
      limit: 100000,
    });
    const state = { playing: true };
    const [result] = await Promise.all([
      playing.finally(() => (state.playing = false)),
      layers && takePictures(page, join(layers.pictures, scene.id), state),
    ]);
    ({ finished } = result);
  });
  const gpu = await page.evaluate(() => window.gpuFrames ?? []);
  await page.context().close();
  return { events, gpu, finished, errors };
}
