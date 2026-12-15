import type { Page } from "@playwright/test";
import { test as base, expect } from "@playwright/test";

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

export const test = base.extend({
  context: async ({ context }, use) => {
    await context.addInitScript(muteTestPage);
    await use(context);
  },
});
export { expect };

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
