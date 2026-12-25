import type { Page } from "@playwright/test";
import { test as base, expect } from "@playwright/test";
import { heartbeatTag, watchContext, watchPage } from "./diagnostics.ts";
import { saveScript } from "./save-script.ts";
import { waitKey } from "../src/debug/wait.ts";

// Keep the actual clock, decoder, note scheduling and volume automation.
// Request a silent sink at construction, before a physical output can open.
// The final zero gain also protects browsers without Web Audio sink selection.
export function muteTestPage() {
  if (window.AudioContext) {
    const supportsSink =
      "sinkId" in AudioContext.prototype &&
      "setSinkId" in AudioContext.prototype;
    window.AudioContext = class extends AudioContext {
      constructor(options?: AudioContextOptions) {
        const config = supportsSink
          ? { ...options, sinkId: { type: "none" } }
          : options;
        super(config);
        const muted = this.createGain();
        muted.gain.value = 0;
        muted.connect(this.destination);
        Object.defineProperty(this, "destination", { value: muted });
      }
    };
  }
  HTMLMediaElement.prototype.play = new Proxy(
    Reflect.get(HTMLMediaElement.prototype, "play"),
    {
      apply(play, media: HTMLMediaElement, args: []) {
        media.volume = 0;
        if (media.volume !== 0) media.muted = true;
        return Reflect.apply(play, media, args);
      },
    },
  );
}

// The titles are only drawn on a real graphics chip, which the runners of CI
// lack. Their plain words stand in on every machine, so that a spec sees the
// same card and hears the same sounds. e2e/title-stage.ts brings them back.
function plainTitles() {
  const proto = HTMLCanvasElement.prototype;
  proto.getContext = new Proxy(Reflect.get(proto, "getContext"), {
    apply: (get, canvas, args: [string, WebGLContextAttributes?]) =>
      args[1]?.failIfMajorPerformanceCaveat
        ? null
        : Reflect.apply(get, canvas, args),
  });
}

// The loading screen stays in sight for a moment and leaves with a jump. That
// would add more than a second to every load. A page whose clock stands still
// goes on as well, since the screen only waits for the animations of its style.
function stillStartup() {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(
    "#startupLoading, #startupLoading * { animation: none !important }",
  );
  document.adoptedStyleSheets.push(sheet);
}

// Specs play many games in a row. The local build would wait between them.
// The single file has no such setting, and Chrome loses the save of a file on a
// reload when a script reads its storage this early.
export function cutWait(key: string) {
  if (location.protocol === "file:") return;
  try {
    if (localStorage.getItem(key) === null) localStorage.setItem(key, "0");
  } catch {
    // An empty page has no storage.
  }
}

export const test = base.extend<{ startupMotion: boolean }>({
  startupMotion: [false, { option: true }],
  context: async ({ context, startupMotion }, use, info) => {
    if (!startupMotion) await context.addInitScript(stillStartup);
    await context.addInitScript({ content: await saveScript() });
    await context.addInitScript(muteTestPage);
    await context.addInitScript(plainTitles);
    await context.addInitScript(cutWait, waitKey);
    // Fix only the presentation lottery. Reel and subtitle draws keep their
    // own sources, while ordinary scene fixtures start at the school gate.
    await context.addInitScript(() => {
      const random = crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues = (values) => {
        if (values instanceof Uint32Array && values.length === 2) {
          values[0] = 0;
          values[1] = 2 ** 31;
          return values;
        }
        // An outing starts on its original picture and stays for 12 games.
        if (values instanceof Uint32Array && values.length === 3) {
          values.set([0, 0, 2 ** 31]);
          return values;
        }
        // After a reversal all three reels start together.
        if (values instanceof Uint16Array) {
          values.fill(0);
          return values;
        }
        random(values);
        // The rare pictures and calls take the lowest rolls. They only
        // appear in a spec that asks for them.
        if (values instanceof Uint32Array && values.length === 1)
          values[0] = 2 ** 29 + Math.floor((values[0] / 8) * 7);
        return values;
      };
    });
    await context.addInitScript(watchPage, {
      tag: heartbeatTag,
      zeroLatency: info.project.name === "firefox",
    });
    const record = watchContext(context);
    await use(context);
    // Collect while the pages are still open; the base fixture closes them.
    await record(info).catch((error: unknown) =>
      console.warn("failure diagnostics were not recorded:", error),
    );
  },
  // The keys already work behind the loading screen, but a lever pulled there
  // has no scene on screen to change from. Begin once the cabinet is shown.
  page: async ({ page }, use) => {
    const goto = page.goto.bind(page);
    const reload = page.reload.bind(page);
    const started = () =>
      page.locator("#startupLoading").waitFor({ state: "detached" });
    page.goto = async (url, options) => {
      const response = await goto(url, options);
      // A spec that asks for less is there to see the loading screen.
      if (options?.waitUntil !== "commit") await started();
      return response;
    };
    page.reload = async (options) => {
      const response = await reload(options);
      await started();
      return response;
    };
    await use(page);
  },
});
export { expect };

export function fixQuestionRoll(page: Page, roll: number) {
  return page.addInitScript((subtitleRoll) => {
    const getRandomValues = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = (values) => {
      if (values instanceof Uint32Array && values.length === 1) {
        if (sessionStorage.getItem("restoring-question"))
          throw new Error("復元中に字幕色を再抽選した");
        values[0] = Math.min(Math.ceil(subtitleRoll * 2 ** 32), 2 ** 32 - 1);
        return values;
      }
      return getRandomValues(values);
    };
  }, roll);
}

// Scenarios that begin a game can pass through its result prompt first.
export async function pullLever(page: Page) {
  const panel = page.locator("#lowerPanel");
  if ((await panel.getAttribute("data-action")) === "bet") await panel.click();
  await panel.click();
}

// Create an untouched game through the UI before editing a test fixture.
// Both clicks are muted by the context fixture and restore the initial setting.
export async function createSave(page: Page) {
  await page.click("#sound");
  await page.click("#sound");
}
