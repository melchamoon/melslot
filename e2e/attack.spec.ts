import { forceNext, toggleAuto } from "./debug.ts";
import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures.ts";
async function spin(page: Page, flag: string) {
  await page.goto("/");

  await forceNext(page, flag);
  await page.click("#lowerPanel");
  for (const key of ["1", "2", "3"]) await page.keyboard.press(key);
  await page.click(".lcd video");
}
test("青7の7音連打は再読み込みで結果を変えず、追加の賭けもない", async ({
  page,
}, testInfo) => {
  await spin(page, "blue");
  const current = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("melslot.v1")!).s);
  const first = await current();
  await page.click("#lowerPanel");
  await page.click("#attack");
  await page.keyboard.press("Space");
  await page.reload();
  await expect(page.locator("#chords .lit")).toHaveCount(3);
  expect((await current()).attack.notes).toEqual(first.attack.notes);
  await page.screenshot({
    path: "test-results/" + testInfo.project.name + "/picking.png",
  });
  for (let n = 0; n < 4; n++) await page.click("#attack");
  const after = await current();
  expect(after.games).toBe(1);
  expect(after.coins).toBe(497);
  expect(after.hits).toBe(1);
  expect(after.left).toBe(
    first.attack.notes.reduce((a: number, b: number) => a + b, 0),
  );
  await expect(page.locator("#event")).toContainText("合計");
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "start",
  );
});
test("ダブルの斜め2本揃いとオートのPUSH", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const epoch = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: epoch });
  await page.clock.pauseAt(epoch + 60_000);
  await spin(page, "double");
  await expect(page.locator(".hit-lit")).toHaveCount(0);
  await toggleAuto(page);
  await page.clock.fastForward(1000);
  await expect(page.locator("#attack")).toBeHidden();
  await page.clock.fastForward(1000);
  await page.clock.fastForward(600);
  await expect(page.locator(".frame")).toHaveAttribute(
    "data-reveal",
    "session",
  );
  await page.clock.fastForward(700);
  await page.clock.fastForward(130);
  await page.clock.fastForward(360);
  await expect(page.locator(".frame")).toHaveAttribute("data-reveal", "double");
  await expect(page.locator(".hit-lit")).toHaveCount(5);
  await expect(page.locator(".lyric")).toBeEmpty();
  await expect(page.locator(".stops button[data-nav]")).toHaveCount(0);
  await expect(page.locator(".hit-lit img[src$='7-red.png']")).toHaveCount(5);
  const layers = await page.locator("#reels").evaluate((wheel) => {
    const ink = [...wheel.querySelectorAll(".hit-lit img")];
    const glow = Number(getComputedStyle(wheel, "::after").zIndex);
    return ink.every((el) => Number(getComputedStyle(el).zIndex) > glow);
  });
  expect(layers).toBe(true);
  await page.screenshot({
    path: "test-results/" + testInfo.project.name + "/double.png",
  });
  await page.clock.fastForward(480);
  await expect(page.locator(".spinning")).toHaveCount(3);
  for (let i = 0; i < 3; i++) await page.clock.fastForward(1000);
  await expect(page.locator("#games")).toHaveText("2");
});
