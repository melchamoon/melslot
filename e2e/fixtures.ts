import type { Page } from "@playwright/test";
import { test as base, expect } from "@playwright/test";

// Keep the actual clock, decoder, note scheduling and volume automation.
// Silence only the final output of each context created by a test page.
// Nothing is written to the player's preferences or the system mixer.
function muteTestPage() {
  if (window.AudioContext) {
    window.AudioContext = class extends AudioContext {
      constructor(options?: AudioContextOptions) {
        super(options);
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

// Create an untouched game through the UI before editing a test fixture.
// Both clicks are muted by the context fixture and restore the initial setting.
export async function createSave(page: Page) {
  await page.click("#sound");
  await page.click("#sound");
}
