import type { Page } from "@playwright/test";
import { categoryOf } from "../src/debug/draw-fields.ts";
export async function openDebug(page: Page, tab?: "draw" | "run" | "films") {
  const panel = page.locator("#debugPanel");
  await panel.waitFor({ state: "attached" });
  if (!(await panel.isVisible())) await page.click("#debugToggle");
  if (tab) await page.click("#tab-" + tab);
}

export async function selectFlag(page: Page, flag: string, setting?: number) {
  await openDebug(page, "draw");
  if (setting !== undefined)
    await page.selectOption("#setting", String(setting));
  const kind = categoryOf(flag);
  if (!kind) throw Error("Missing debug group for " + flag);
  await page.click('[data-force-group="' + kind + '"]');
  await page.selectOption("#force", flag);
}
export async function forceNext(page: Page, flag: string, setting?: number) {
  await selectFlag(page, flag, setting);
  await page.click("#queueFlag");
}
export async function forceDetails(
  page: Page,
  flag: string,
  settings: Record<string, string>,
  setting?: number,
) {
  await selectFlag(page, flag, setting);
  await page.check("#useDetails");
  for (const [key, value] of Object.entries(settings)) {
    const input = page.locator("#draw-" + key);
    // The change handler rebuilds the fields synchronously. Inspect the
    // completed form in one call instead of polling it on the page's clock.
    const fields = await page.locator('[id^="draw-"]').evaluateAll((els) =>
      els.map((el) => ({
        key: el.id.slice(5),
        select: el instanceof HTMLSelectElement,
      })),
    );
    const field = fields.find((entry) => entry.key === key);
    if (!field) {
      throw Error(
        `No debug field "${key}" for ${flag}. Available: ${fields.map((entry) => entry.key).join(", ")}`,
      );
    }
    if (field.select) await input.selectOption(value);
    else await input.fill(value);
  }
  await page.click("#queueFlag");
}
export async function toggleAuto(page: Page) {
  await openDebug(page);
  await page.click("#auto");
}
