import type { Page } from "@playwright/test";
import { expect } from "./fixtures.ts";

// The slideshow decodes detached images. Its first visible shot doesn't
// guarantee the others are ready, and page.clock doesn't drive the decoder.
export async function observeConcertShots(page: Page) {
  await page.addInitScript(() => {
    const decode: typeof HTMLImageElement.prototype.decode =
      Object.getOwnPropertyDescriptor(
        HTMLImageElement.prototype,
        "decode",
      )!.value;
    const ready = new Set<string>();
    HTMLImageElement.prototype.decode = async function () {
      await decode.call(this);
      if (!this.dataset.shot) return;
      ready.add(this.src.split("/").pop()!);
      document.documentElement.dataset.readyConcertShots = [...ready].join(" ");
    };
  });
}

export async function readyConcertShots(page: Page, ...names: string[]) {
  await expect
    .poll(async () =>
      (
        (await page.locator("html").getAttribute("data-ready-concert-shots")) ??
        ""
      ).split(" "),
    )
    .toEqual(expect.arrayContaining(names.map((name) => name + ".jpg")));
}
