import { test, expect } from "@playwright/test";
test("回転中にリロードしても続きから遊べる", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  await page.goto("/");
  const click = (id) => page.locator("#" + id).click();
  await page.screenshot({ path: "test-results/start.png" });
  await click("fast");
  await click("menu");
  await page.selectOption("#force", "bell");
  await click("ok");
  await click("start");
  await page.getByLabel("中リール停止").click();
  await page.reload();
  await expect(page.getByLabel("中リール停止")).toBeDisabled();
  await page.getByLabel("右リール停止").click();
  await page.getByLabel("左リール停止").click();
  await expect(page.locator("#coins")).toHaveText("512");
  await expect(page.locator("#games")).toHaveText("1");
  await page.reload();
  await expect(page.locator("#coins")).toHaveText("512");
  expect(errors).toEqual([]);
});
