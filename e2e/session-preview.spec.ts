import { test, expect, createSave } from "./fixtures.ts";
import { openDebug } from "./debug.ts";
for (const [kind, title] of [
  ["opening", "プロローグBONUS"],
  ["upper", "上位ライブRUSH"],
  ["revive", "復活"],
  ["legend", "DUAL DRIVE"],
]) {
  test("SESSION試写 " + kind, async ({ page }) => {
    await page.goto("/");
    await createSave(page);
    const saved = () =>
      page.evaluate(() => window.testSave.getItem("melslot.v3"));
    const before = await saved();
    await openDebug(page, "films");
    await page.click('[data-session-preview="' + kind + '"]');
    await expect(page.locator(".bar-cut")).toBeVisible({ timeout: 10000 });
    await expect(page.locator("#sessionLamp")).toHaveAttribute(
      "data-state",
      "on",
    );
    await expect(page.locator("#awardArt")).toContainText(title, {
      timeout: 8000,
    });
    await openDebug(page, "films");
    await page.click("#endPreview");
    await expect(page.locator(".frame[data-bar]")).toHaveCount(0);
    expect(await saved()).toBe(before);
  });
}
