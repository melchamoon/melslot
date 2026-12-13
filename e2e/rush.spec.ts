import { test, expect } from "./fixtures.ts";
test("HOLD中の残りゲーム数と昇格をリロード後も維持", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await page.click("#fast");
  const step = async (flag: string) => {
    await page.click("#menu");
    await page.selectOption("#force", flag);
    await page.click("#ok");
    await page.click("#start");
    for (const key of ["1", "2", "3"]) await page.keyboard.press(key);
  };
  await step("hold");
  await expect(page.locator("#hold")).toContainText("×2");
  await expect(page.locator('#skills [data-level="2"]')).toHaveCount(1);
  await expect(page.locator("#count")).toHaveText("残り 20 G");
  await page.screenshot({
    path: "test-results/" + testInfo.project.name + "/hold.png",
  });
  await step("strong");
  await page.reload();
  await expect(page.locator("#count")).toHaveText("残り 20 G");
  await expect(page.locator("#hold")).toContainText("×1");
  await page.screenshot({
    path: "test-results/" + testInfo.project.name + "/hold-up.png",
  });
  await step("miss");
  await page.click(".lcd video");
  await expect(page.locator("#stage")).toHaveText("ダブルボーナス");
  await expect(page.locator("#hold")).toBeHidden();
});
