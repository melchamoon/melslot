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
    expect(rect.width).toBeLessThanOrEqual(Math.min(width, 510));
    expect(rect.y).toBeGreaterThanOrEqual(-1);
    await page.screenshot({
      path:
        "test-results/" + testInfo.project.name + "/screen-" + width + ".png",
    });
    for (const id of ["menu", "data", "story"]) {
      if (id === "story") await page.click("#menu");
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
  });
}
