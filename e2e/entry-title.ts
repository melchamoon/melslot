import type { Page } from "@playwright/test";
import { expect } from "./fixtures.ts";
import { entryTitle } from "./reveal-times.ts";

// The reels wait for the entry card. Pass it and expect them to spin.
export async function passEntryTitle(page: Page) {
  const card = page.locator("#encoreStart");
  if (!(await card.count())) return;
  await expect(page.locator(".spinning")).toHaveCount(0);
  const short =
    (await card.getAttribute("data-phase")) === "st" ||
    (await card.getAttribute("data-still")) !== null;
  await page.clock.fastForward(short ? entryTitle.short : entryTitle.long);
  await expect(page.locator(".spinning")).toHaveCount(3);
}
