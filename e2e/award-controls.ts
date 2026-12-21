import type { Page } from "@playwright/test";
import { expect } from "./fixtures.ts";
import { bonusUnlock, flowerUnlock, freezeHold } from "./reveal-times.ts";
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
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "wait",
  );
  if (clock === "paused") {
    // A session lever spins the reels backward first. The symbols follow it.
    if (await page.locator('.frame[data-reveal="freeze"]').count()) {
      const color = await page.evaluate(
        () => JSON.parse(window.testSave.getItem("melslot.v3")!).s.spin.freeze,
      );
      await page.clock.runFor(color === "blue" ? 2655 : freezeHold);
      await expect(page.locator('.frame[data-reveal="freeze"]')).toHaveCount(0);
    }
    const jackpot = await page.locator(".frame[data-jackpot]").count();
    await page.clock.runFor(jackpot ? bonusUnlock : flowerUnlock);
  }
  await expect(page.locator(".frame[data-reveal], .light-guide")).toHaveCount(
    0,
    { timeout: freezeHold + bonusUnlock + 2000 },
  );
  await expect(page.locator(".spinning")).toHaveCount(3);
}
// A winning lever plays its reveal before the physical reels spin. A session
// freeze followed by the jackpot rise holds them for up to ten seconds, so
// wait for the reveal itself rather than the reels' default timeout.
export async function spinAfterReveal(page: Page) {
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0, {
    timeout: freezeHold + bonusUnlock + 2000,
  });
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
