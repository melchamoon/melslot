import type { Page } from "@playwright/test";
import { expect } from "./fixtures.ts";
import { entryTitle } from "./reveal-times.ts";

// How long the title on the LCD holds the reels, or 0 without one.
export async function titleTime(page: Page) {
  const card = page.locator("#encoreStart");
  if (!(await card.count())) return 0;
  const name = await card.getAttribute("data-title");
  if (name !== "live" && name !== "encore" && name !== "upper")
    throw new Error("Unknown title: " + name);
  return entryTitle[name];
}

/** The words of the title stand in the middle of the LCD. */
export async function expectCentered(page: Page) {
  const offsets = await page
    .locator("#encoreStart > strong")
    .evaluate((words) => {
      const title = words.getBoundingClientRect();
      const lcd = words.closest(".lcd")!.getBoundingClientRect();
      return [
        title.x + title.width / 2 - (lcd.x + lcd.width / 2),
        title.y + title.height / 2 - (lcd.y + lcd.height / 2),
      ];
    });
  for (const offset of offsets) expect(offset).toBeCloseTo(0, 0);
}

// The reels wait for the title. Pass it and expect them to spin.
export async function passEntryTitle(page: Page) {
  const held = await titleTime(page);
  if (!held) return;
  await expect(page.locator(".spinning")).toHaveCount(0);
  await page.clock.fastForward(held);
  await expect(page.locator(".spinning")).toHaveCount(3);
}
