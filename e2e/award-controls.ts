import type { Page } from "@playwright/test";
import { expect } from "./fixtures.ts";
import { bonusUnlock, flowerUnlock } from "./reveal-times.ts";
import { openDebug } from "./debug.ts";

export async function pauseAwardClock(page: Page) {
  const epoch = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: epoch });
  await page.clock.pauseAt(epoch + 60_000);
}

// An accepted wager stays locked through the full reveal. Advance only a
// test-owned clock. Repeated taps must never be used to shorten the sequence.
export async function finishReveal(
  page: Page,
  clock: "live" | "paused" = "live",
) {
  if (await page.locator(".frame[data-bar]").count()) {
    for (const key of "123") await page.keyboard.press(key);
    await expect(page.locator("#sessionLamp")).toHaveAttribute(
      "data-state",
      "rainbow",
    );
    if (clock === "paused") await page.clock.runFor(2630);
    await expect(page.locator(".frame[data-bar]")).toHaveCount(0);
    return;
  }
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
    { timeout: bonusUnlock + 2000 },
  );
  await expect(page.locator(".spinning")).toHaveCount(3);
}
// Wait for an automatic reverse spin to finish before stopping the reels.
export async function spinAfterReveal(page: Page) {
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0, {
    timeout: bonusUnlock + 2000,
  });
  await expect(page.locator(".spinning")).toHaveCount(3);
}
export async function acceptAward(
  page: Page,
  clock: "live" | "paused" = "live",
) {
  await expect(page.locator("#awardArt")).toBeHidden();
  await page.click("#lowerPanel");
  if (!(await page.locator(".frame[data-bar]").count()))
    await expect(page.locator("#reels")).toHaveAttribute("aria-busy", "true");
  await finishReveal(page, clock);
  await expect(page.locator("#awardArt")).toBeVisible();
}
export async function previewFilm(page: Page, clip: string) {
  await openDebug(page, "films");
  await page.click('[data-preview="' + clip + '"]');
}
