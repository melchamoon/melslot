import { key as save } from "../../../src/storage.ts";
import { chromium, type BrowserContext } from "@playwright/test";
import { muteTestPage } from "../../../e2e/fixtures.ts";
import type { Snapshot } from "./checkpoint.ts";

const options = {
  headless: true,
  args: [
    "--mute-audio",
    "--disable-audio-output",
    "--force-device-scale-factor=2",
  ],
};

export async function openCamera() {
  if (process.env.CHROME_PATH) {
    return chromium.launch({
      ...options,
      executablePath: process.env.CHROME_PATH,
    });
  }
  try {
    return await chromium.launch({ ...options, channel: "chrome" });
  } catch (error) {
    if (!(
      error instanceof Error && /not found|doesn't exist/.test(error.message)
    ))
      throw error;
    return chromium.launch(options);
  }
}

export const viewport = { width: 504, height: 896 };
export { save };

// The game starts muted. Also reject accidental audio initialisation before
// playback and rely on the E2E fixture's silent sink for media and Web Audio.
function init({ key, seed }: { key: string; seed: Snapshot }) {
  localStorage.setItem(
    key,
    JSON.stringify({ ...seed, sound: false, levels: { music: 0, fx: 0 } }),
  );
  window.playguideAudioContexts = 0;
  if (window.AudioContext) {
    window.AudioContext = new Proxy(window.AudioContext, {
      construct() {
        window.playguideAudioContexts++;
        throw new Error("Unexpected audio in silent capture");
      },
    });
  }
  document.addEventListener(
    "pointerdown",
    (e) => {
      const circle = document.createElement("div");
      circle.style.cssText = [
        "position:fixed;width:31px;height:31px;pointer-events:none",
        "border:2px solid #fffe;border-radius:50%;z-index:1200",
        "background:#ffc26850;box-shadow:0 0 7px #3d1c0355,inset 0 0 2px #fff7",
      ].join(";");
      circle.style.top = e.clientY - 15.5 + "px";
      circle.style.left = e.clientX - 15.5 + "px";
      (document.querySelector("dialog[open]") || document.body).append(circle);
      const fade = circle.animate(
        [
          { transform: "scale(.52)", opacity: 1 },
          { transform: "scale(1.6)", opacity: 0 },
        ],
        { duration: 400, easing: "ease-out" },
      );
      fade.onfinish = () => circle.remove();
    },
    true,
  );
}

export async function prepare(
  context: BrowserContext,
  url: string,
  seed: Snapshot,
) {
  await context.addInitScript(muteTestPage);
  await context.addInitScript(init, { key: save, seed });
  // Do not depend on a live deployment or any external assets.
  const origin = new URL(url).origin;
  await context.route("**/*", (route) => {
    const resource = new URL(route.request().url());
    return resource.origin === origin || resource.protocol === "data:"
      ? route.continue()
      : route.abort();
  });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.setDefaultTimeout(12000);
  await page.goto(url);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForSelector("#debugPanel", { state: "attached" });
  await page.addStyleTag({
    content:
      "#debugToggle,#debugPanel,#queued,#debugShade{display:none!important}",
  });
  await page.waitForFunction(() => {
    const reels = [...document.querySelectorAll<HTMLImageElement>(".reel img")];
    return (
      reels.length > 1 &&
      reels.every((img) => img.complete && img.naturalWidth > 0)
    );
  });
  return { page, errors };
}
