import { test, expect, createSave } from "./fixtures.ts";
import { observeTakes, playLog, readyTakes } from "./takes.ts";
import { choose, openDebug } from "./debug.ts";
for (const [kind, title] of [
  ["opening", "ボーナス確定"],
  ["upper", "上位ライブRUSH"],
  ["revive", "復活"],
  ["legend", "DUAL DRIVE"],
]) {
  test("SESSION試写 " + kind, async ({ page }) => {
    await observeTakes(page);
    await page.goto("/");
    await readyTakes(page);
    await createSave(page);
    const saved = () =>
      page.evaluate(() => window.testSave.getItem("melslot.v3"));
    const before = await saved();
    await openDebug(page, "films");
    const audible = kind === "opening" || kind === "revive";
    await choose(page, "sessionChime", audible ? "on" : "off");
    await page.click('[data-session-preview="' + kind + '"]');
    await expect(page.locator(".bar-cut")).toBeVisible({ timeout: 10000 });
    await expect(page.locator("#sessionLamp")).toHaveAttribute(
      "data-state",
      "on",
    );
    expect(
      (await playLog(page)).filter((t) => t.key === "sessionChime"),
    ).toHaveLength(audible ? 1 : 0);
    await expect(page.locator("#awardArt")).toContainText(title, {
      timeout: 8000,
    });
    await openDebug(page, "films");
    await page.click("#endPreview");
    await expect(page.locator(".frame[data-bar]")).toHaveCount(0);
    expect(await saved()).toBe(before);
  });
}
