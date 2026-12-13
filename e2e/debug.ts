import type { Page } from "@playwright/test";

export async function openDebug(page: Page, tab?: "draw" | "run" | "films") {
  const panel = page.locator("#debugPanel");
  await panel.waitFor({ state: "attached" });
  if (!(await panel.isVisible())) await page.click("#debugToggle");
  if (tab) await page.click("#tab-" + tab);
}

export async function forceNext(page: Page, flag: string, setting?: number) {
  await openDebug(page, "draw");
  if (setting) await page.selectOption("#setting", String(setting));
  await page.selectOption("#force", flag);
}

export async function toggleAuto(page: Page) {
  await openDebug(page);
  await page.click("#auto");
}
