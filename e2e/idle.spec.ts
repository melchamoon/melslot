import { test, expect } from "./fixtures.ts";
import { openDebug } from "./debug.ts";

test("初回表示のまま待機しても映像は始まらず、そのまま遊技できる", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto("/");
  await expect(page.locator("#startupLoading")).toHaveCount(0);
  await page.clock.fastForward(16000);
  await expect(page.locator(".lcd > video")).toHaveCount(1);
  await expect(page.locator(".lcd > video:visible")).toHaveCount(0);
  await expect(page.locator(".filmTitle")).toHaveCount(0);
  await expect(page.locator("#coins")).toHaveText("500");
  await expect(page.locator("#games")).toHaveText("0");
  await page.click("#lowerPanel");
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator("#coins")).toHaveText("497");
});

test("演出プレビューからオープニングが削除されている", async ({ page }) => {
  await page.goto("/");
  await openDebug(page, "films");
  await expect(page.locator('[data-preview="opening"]')).toHaveCount(0);
});
