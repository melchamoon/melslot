import { execFileSync } from "node:child_process";
import { mkdirSync, renameSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { Locator, Page } from "@playwright/test";
import { createServer } from "vite";
import { sealRecord } from "../src/save-codec.ts";
import { key } from "../src/storage.ts";
import { waitKey } from "../src/debug/wait.ts";
import { initial } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import { forceDetails, forceNext } from "../e2e/debug.ts";
import { cutWait, muteTestPage } from "../e2e/fixtures.ts";
import { saveScript } from "../e2e/save-script.ts";
import { shootCabinet } from "./cabinet-view.ts";
import { openCamera } from "./camera.ts";

// Capture a scene without adding a throwaway spec to e2e/.
// The scenario module lives anywhere (a scratch directory is fine) and
// default-exports async (shot) => { ... }. See docs/testing.md.
interface OpenOptions {
  state?: Partial<GameState>;
  random?: number;
  clock?: boolean;
}
export interface Shot {
  page: Page;
  initial: typeof initial;
  open(options?: OpenOptions): Promise<void>;
  forceNext(flag: string, setting?: number): Promise<void>;
  forceDetails(flag: string, details: Record<string, string>): Promise<void>;
  closeDebug(): Promise<void>;
  lever(): Promise<void>;
  stop(order?: string): Promise<void>;
  shot(name: string, target?: Locator): Promise<string>;
  cabinet(name: string): Promise<string>;
  mark(name: string): void;
}

const usage =
  "usage: npm run shot -- <scenario.ts> [--out dir] [--video] " +
  "[--browser chrome|firefox|webkit]";
const args = process.argv.slice(2);
const scenario = args.find((a) => !a.startsWith("--"));
if (!scenario) throw Error(usage);
const flag = (name: string) => args.includes(name);
const outIndex = args.indexOf("--out");
const out = resolve(
  outIndex >= 0 ? args[outIndex + 1] : join(tmpdir(), "melslot-shots"),
);
mkdirSync(out, { recursive: true });
const video = flag("--video");
const browserIndex = args.indexOf("--browser");
const wanted = browserIndex >= 0 ? args[browserIndex + 1] : "chrome";
const browserName = (["chrome", "firefox", "webkit"] as const).find(
  (name) => name === wanted,
);
if (!browserName) throw Error(usage);

const server = await createServer({
  logLevel: "error",
  server: { host: "127.0.0.1", port: 0 },
});
await server.listen();
const address = server.httpServer?.address();
if (!address || typeof address === "string") throw Error("No server port");
const { port } = address;
const url = `http://127.0.0.1:${port}/`;
const browser = await openCamera(true, browserName);
const viewport = { width: 390, height: 844 };
const context = await browser.newContext({
  viewport,
  recordVideo: video ? { dir: out, size: viewport } : undefined,
});
await context.addInitScript({ content: await saveScript() });
await context.addInitScript(muteTestPage);
await context.addInitScript(cutWait, waitKey);
const page = await context.newPage();
const started = performance.now();
const marks: [string, number][] = [];
page.on("pageerror", (e) => console.error("pageerror:", e.message));
let count = 0;
const next = (name: string) =>
  join(out, `${String(++count).padStart(2, "0")}-${name}.png`);

const api: Shot = {
  page,
  initial,
  async open({ state, random, clock } = {}) {
    if (clock) await page.clock.install({ time: Date.UTC(2026, 0, 1) });
    if (random !== undefined)
      await page.addInitScript((r) => (Math.random = () => r), random);
    if (state) {
      const s = { ...initial(), ...state };
      const seed = await page.addInitScript(
        ([k, data]) => localStorage.setItem(k, data),
        [
          key,
          sealRecord(
            JSON.stringify({ s, levels: {}, sound: false }),
            "save",
            true,
          ),
        ] as const,
      );
      await page.goto(url, { waitUntil: "domcontentloaded" });
      await seed.dispose();
    } else await page.goto(url, { waitUntil: "domcontentloaded" });
    await page.locator("#startupLoading").waitFor({ state: "detached" });
  },
  forceNext: (f, setting) => forceNext(page, f, setting),
  forceDetails: (f, details) => forceDetails(page, f, details),
  async closeDebug() {
    if (await page.locator("#debugPanel").isVisible())
      await page.keyboard.press("Escape");
  },
  lever: () => page.keyboard.press("Space"),
  async stop(order = "123") {
    for (const k of order) await page.keyboard.press(k);
  },
  async shot(name, target) {
    const path = next(name);
    await (target ?? page).screenshot({ path });
    console.log(path);
    return path;
  },
  async cabinet(name) {
    const path = next(name);
    await shootCabinet(page, path);
    console.log(path);
    return path;
  },
  mark(name) {
    marks.push([name, (performance.now() - started) / 1000]);
  },
};

try {
  const run = await import(pathToFileURL(resolve(scenario)).href);
  await run.default(api);
} finally {
  await context.close();
  const recorded = await page.video()?.path();
  await browser.close();
  await server.close();
  if (recorded) {
    const movie = join(out, "video.webm");
    renameSync(recorded, movie);
    console.log(movie);
    // Real-time frames keep CSS flashes that a paused clock cannot show.
    for (const [name, time] of marks) {
      const path = join(out, `mark-${name}.png`);
      execFileSync(
        "ffmpeg",
        ["-v", "error", "-y", "-ss", String(time)].concat([
          "-i",
          movie,
          "-frames:v",
          "1",
          path,
        ]),
      );
      console.log(path);
    }
  }
}
