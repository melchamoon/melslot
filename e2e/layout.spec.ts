import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures.ts";
for (const [width, height] of [
  [320, 568],
  [375, 667],
  [390, 844],
  [430, 932],
  [1366, 768],
  [1440, 900],
  [844, 390],
] as const) {
  test("画面内に収まる " + width + "x" + height, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    const rect = await page.locator("main").boundingBox();
    if (!rect) throw Error("missing cabinet");
    expect(rect.height).toBeLessThanOrEqual(height + 1);
    expect(rect.width).toBeCloseTo(Math.min(width, height * 0.575), 0);
    expect(rect.y).toBeGreaterThanOrEqual(-1);
    await page.screenshot({
      path:
        "test-results/" + testInfo.project.name + "/screen-" + width + ".png",
    });
    for (const id of ["menu", "data"]) {
      await page.click("#" + id);
      const panel = page.locator("dialog#panel");
      await expect(panel).toBeVisible();
      if (id === "menu") {
        const guide = panel.locator("details#howto");
        const summary = guide.locator(":scope > summary");
        await expect(summary).toHaveText("遊び方");
        await expect(guide).toHaveJSProperty("open", false);
        await summary.click();
        await expect(guide).toHaveJSProperty("open", true);
        await expect(
          guide.getByRole("heading", { name: "LIVE JUDGE", exact: true }),
        ).toBeVisible();
      }
      expect(
        await panel.evaluate((el) => el.scrollWidth - el.clientWidth),
      ).toBeLessThanOrEqual(1);
      await panel
        .locator("img")
        .evaluateAll((images: HTMLImageElement[]) =>
          Promise.all(images.map((img) => img.decode())),
        );
      if (width === 390)
        await page.screenshot({
          path: "test-results/" + testInfo.project.name + "/" + id + ".png",
        });
      await page.keyboard.press("Escape");
      await expect(panel).toBeHidden();
    }
    if (testInfo.project.name === "chrome" && width === 390) {
      await test.step("ノッチのある縦画面と横画面でも設定・配当表を操作", () =>
        checkSafeMenus(page));
    }
  });
}

async function checkSafeMenus(page: Page) {
  const session = await page.context().newCDPSession(page);
  const panel = page.locator("#panel");
  const close = panel.locator(".close-button");
  for (const [width, height, top, right, bottom, left] of [
    [393, 852, 0, 0, 0, 0],
    [393, 852, 59, 0, 34, 0],
    [852, 393, 0, 0, 21, 59],
    [667, 375, 0, 34, 21, 34],
  ] as const) {
    await page.setViewportSize({ width, height });
    await session.send("Emulation.setSafeAreaInsetsOverride", {
      insets: { top, right, bottom, left },
    });
    await page.click("#menu");
    for (const payout of [false, true]) {
      if (payout) await page.click("#payoutTable");
      const box = await panel.boundingBox();
      if (!box) throw Error("missing menu");
      expect(
        Math.abs(box.x * 2 + box.width - (width + left - right)),
      ).toBeLessThan(1);
      expect(
        Math.abs(box.y * 2 + box.height - (height + top - bottom)),
      ).toBeLessThan(1);
      expect(box.height).toBeLessThanOrEqual(
        Math.min(0.9 * height, height - top - bottom) + 0.1,
      );
      if (payout && !top && !bottom)
        expect(box.height).toBeCloseTo(height * 0.9, 1);
      for (const el of [panel, close, panel.locator("#content > h2")]) {
        const rect = await el.boundingBox();
        if (!rect) throw Error("missing dialog control");
        expect(rect.x).toBeGreaterThanOrEqual(left);
        expect(rect.y).toBeGreaterThanOrEqual(top);
        expect(rect.x + rect.width).toBeLessThanOrEqual(width - right);
        expect(rect.y + rect.height).toBeLessThanOrEqual(height - bottom);
      }
      await expect(close).toHaveCSS("height", "44px");
      await expect(close).toHaveCSS("width", "44px");
    }
    const last = panel.locator(".payout").last();
    await last.click();
    await expect(last).toHaveAttribute("aria-pressed", "true");
    await expect(last).toBeInViewport({ ratio: 1 });
    await expect(panel.locator("#payoutExample")).toBeInViewport({ ratio: 1 });
    await panel.locator("#backToMenu").click();
    await expect(panel.locator("#howto")).toBeAttached();
    await close.click();
    await expect(panel).toBeHidden();
    if (width === 667) {
      const cabinet = page.locator("main");
      const before = await cabinet.boundingBox();
      if (!before) throw Error("missing cabinet");
      expect(before.x + before.width / 2).toBeCloseTo(width / 2, 0);
      await page.click("#debugToggle");
      for (const selector of ["#debugPanel", "#debugClose"]) {
        const rect = await page.locator(selector).boundingBox();
        if (!rect) throw Error("missing " + selector);
        expect(rect.x).toBeGreaterThanOrEqual(left);
        expect(rect.x + rect.width).toBeLessThanOrEqual(width - right);
      }
      expect(await cabinet.boundingBox()).toEqual(before);
      await page.click("#debugClose");
      await expect(page.locator("#debugPanel")).toBeHidden();
      expect(await cabinet.boundingBox()).toEqual(before);
    }
  }
  await session.detach();
}
