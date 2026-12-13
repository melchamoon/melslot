import { test, expect } from "./fixtures.ts";
import { pathToFileURL } from "node:url";
test("単体HTMLをローカルで開き、動画と保存を確認", async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  page.on("request", (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  await context.setOffline(true);
  // A natural gold 7 with a DUAL DRIVE follow-up, without any debug UI.
  await page.addInitScript(() => {
    Math.random = () => 0;
  });
  await page.goto(pathToFileURL("standalone/melslot.html").href);
  const notices = page.locator("#notices");
  await expect(notices).toContainText("SIL OPEN FONT LICENSE");
  await expect(notices).not.toContainText("VOICEVOX");
  await expect(notices).toContainText("melchamoon/melzon");
  await expect(page.locator("#coins")).toHaveText("500");
  await page
    .locator(".reel img")
    .evaluateAll((images: HTMLImageElement[]) =>
      Promise.all(images.map((img) => img.decode())),
    );
  await page.click("#menu");
  await expect(page.locator("#force, #auto, #setting")).toHaveCount(0);
  await page.click("#ok");
  await page.click("#start");
  for (const k of ["1", "2", "3"]) await page.keyboard.press(k);
  await page.waitForFunction(
    () => document.querySelector<HTMLVideoElement>("video")!.currentTime > 0.1,
  );
  await page.click("video");
  await page.reload();
  await expect(page.locator("#hits")).toHaveText("1");
  await expect(page.locator("#coins")).toHaveText("497");
  await page.click("#menu");
  await page.click("#story");
  await page
    .locator(".chapter img")
    .evaluateAll((images: HTMLImageElement[]) =>
      Promise.all(images.map((img) => img.decode())),
    );
  expect(errors).toEqual([]);
});
