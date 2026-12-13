import { test, expect } from "@playwright/test";
import fs from "node:fs/promises";
test("途中データを書き出し、読込取消後も元の記録を保持、確認後に復元", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await page.click("#fast");
  await page.click("#menu");
  await page.selectOption("#force", "bell");
  await page.click("#ok");
  await page.click("#start");
  await page.keyboard.press("2");
  await page.click("#data");
  await page.click("#transfer");
  const download = page.waitForEvent("download");
  await page.click("#exportSave");
  const save = await download;
  const path = testInfo.outputPath("save.json");
  await save.saveAs(path);
  const copy = JSON.parse(await fs.readFile(path, "utf8"));
  expect(copy.data.s.spin.stopped).toEqual([1]);
  await page.keyboard.press("Escape");
  await page.keyboard.press("1");
  await page.keyboard.press("3");
  await expect(page.locator("#coins")).toHaveText("512");
  await page.click("#data");
  await page.click("#transfer");
  await page.setInputFiles("#saveFile", {
    name: "invalid.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}"),
  });
  await expect(page.locator("#importInfo")).toContainText("読み込めません");
  await page.setInputFiles("#saveFile", path);
  await expect(page.locator("#importInfo")).toContainText("497 枚");
  await page.click("#cancelImport");
  await expect(page.locator("#coins")).toHaveText("512");
  await page.setInputFiles("#saveFile", path);
  await page.click("#confirmImport");
  await page.reload();
  await expect(page.locator("#coins")).toHaveText("497");
  await expect(page.getByLabel("中リール停止")).toBeDisabled();
  await expect(page.locator(".stops button:enabled")).toHaveCount(2);
  await page.keyboard.press("1");
  await page.keyboard.press("3");
  await expect(page.locator("#coins")).toHaveText("512");
  await expect(page.locator("#games")).toHaveText("1");
});
