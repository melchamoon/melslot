import type { Page } from "@playwright/test";
import { expect } from "./fixtures.ts";
import { bonusUnlock, flowerUnlock } from "./reveal-times.ts";
import { openDebug } from "./debug.ts";

// An accepted wager stays locked through the full reveal. Advance only a
// test-owned clock. Repeated taps must never be used to shorten the sequence.
export async function finishReveal(
  page: Page,
  clock: "live" | "paused" = "live",
) {
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "wait",
  );
  if (clock === "paused") {
    const jackpot = await page.locator(".frame[data-jackpot]").count();
    await page.clock.runFor(jackpot ? bonusUnlock : flowerUnlock);
  }
  await expect(page.locator(".frame[data-reveal], .light-guide")).toHaveCount(
    0,
    { timeout: 6500 },
  );
  await expect(page.locator(".spinning")).toHaveCount(3);
}
export async function acceptAward(
  page: Page,
  clock: "live" | "paused" = "live",
) {
  await expect(page.locator("#awardArt")).toBeHidden();
  await page.click("#lowerPanel");
  await expect(page.locator("#reels")).toHaveAttribute("aria-busy", "true");
  await finishReveal(page, clock);
  await expect(page.locator("#awardArt")).toBeVisible();
}
export async function previewFilm(page: Page, clip: string) {
  await openDebug(page, "films");
  await page.click('[data-preview="' + clip + '"]');
}
