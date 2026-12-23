import { openRecord } from "../src/save-codec.ts";
import { forceNext } from "./debug.ts";
import { test, expect } from "./fixtures.ts";
import fs from "node:fs/promises";
test("途中データを書き出し、読込取消後も元の記録を保持、確認後に復元", async ({
  page,
}, testInfo) => {
  await page.goto("/");

  await forceNext(page, "common");
  await page.click("#lowerPanel");
  await page.keyboard.press("2");
  await page.click("#data");
  await page.click("#transfer");
  const download = page.waitForEvent("download");
  await page.click("#exportSave");
  const save = await download;
  expect(save.suggestedFilename()).toMatch(/^melslot-.*G\.melslot$/);
  const path = testInfo.outputPath("save.melslot");
  await save.saveAs(path);
  const raw = await fs.readFile(path, "utf8");
  const copy = JSON.parse(openRecord(raw, "transfer", true));
  expect(copy.s.spin.stopped).toEqual([1]);
  expect(copy).not.toHaveProperty("fast");
  expect(copy.s).not.toHaveProperty("started");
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
  await expect(page.locator("#importInfo")).toContainText(await page.title());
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
