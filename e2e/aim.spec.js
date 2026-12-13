import { test, expect } from "@playwright/test";
test("二つ止めた時点で狙う7を表示し、動画を待たずに最後のリールを停止", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await page.click("#fast");
  for (const [item, label] of [
    ["bonus", "赤7"],
    ["blue", "青7"],
    ["premium", "金7"],
  ]) {
    await page.click("#menu");
    await page.selectOption("#force", item);
    await page.click("#ok");
    await page.click("#start");
    await page.keyboard.press("3");
    await expect(page.locator("#aim")).toBeHidden();
    await page.keyboard.press("2");
    await expect(page.locator("#target")).toHaveAttribute("alt", label);
    if (item === "bonus") {
      await page.waitForFunction(
        () => document.querySelector("#aim video").currentTime > 0.5,
      );
      await page.screenshot({
        path: "test-results/" + testInfo.project.name + "/aim.png",
      });
      await page.reload();
      await expect(page.locator("#aim")).toBeVisible();
    }
    await page.keyboard.press("1");
    await expect(page.locator("#aim video")).toHaveCount(0);
    await page.click(".lcd > video");
    if (item === "blue")
      for (let n = 0; n < 7; n++) await page.keyboard.press("Space");
  }
  await expect(page.locator("#hits")).toHaveText("3");
});
