import { observeBank, expectBank } from "./sample-bank.ts";
import { test, expect } from "./fixtures.ts";
test("通信がなくてもリロードして動画付きでプレイ", async ({
  page,
  context,
}) => {
  // A natural gold 7 with a DUAL DRIVE follow-up, without any debug UI.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(observeBank);
  await page.addInitScript(() => {
    Math.random = () => 0;
  });
  await page.goto("http://127.0.0.1:4374/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);

  await page.click("#menu");
  await expect(page.locator("#force, #auto, #setting")).toHaveCount(0);
  await page.click("#ok");
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator("#queued, #debugPanel")).toHaveCount(0);
  const range = await page.evaluate(async () => {
    const response = await fetch("./assets/premium.mp4", {
      headers: { Range: "bytes=0-99" },
    });
    return [response.status, (await response.arrayBuffer()).byteLength];
  });
  expect(range).toEqual([206, 100]);
  await page.click("#lowerPanel");
  for (const key of ["1", "2", "3"]) await page.keyboard.press(key);
  await page.waitForFunction(
    () => document.querySelector<HTMLVideoElement>("video")!.currentTime > 0.2,
  );
  await page.click("video");
  await page.reload();
  await expect(page.locator("#hits")).toHaveText("1");
  await expectBank(page);
});
