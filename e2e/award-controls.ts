import type { Page } from "@playwright/test";
import { expect } from "./fixtures.ts";
import { openDebug } from "./debug.ts";

// Accept the next wager and skip only its decorative reverse rotation.
export async function acceptAward(page: Page) {
  await expect(page.locator("#awardArt")).toBeHidden();
  await page.click("#lowerPanel");
  await expect(page.locator("#reels")).toHaveAttribute("aria-busy", "true");
  await page.click("#lowerPanel");
  await expect(page.locator("#awardArt")).toBeVisible();
  await expect(page.locator(".spinning")).toHaveCount(3);
}
export async function previewFilm(page: Page, clip: string) {
  await openDebug(page, "films");
  await page.click('[data-preview="' + clip + '"]');
}
