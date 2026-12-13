import { test, expect } from "./fixtures.ts";
test("通信がなくてもリロードして動画付きでプレイ", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.click("#fast");
  await page.click("#menu");
  await page.selectOption("#force", "premium");
  await page.click("#ok");
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator("#queued")).toContainText("プレミア");
  const range = await page.evaluate(async () => {
    const response = await fetch("./assets/premium.mp4", {
      headers: { Range: "bytes=0-99" },
    });
    return [response.status, (await response.arrayBuffer()).byteLength];
  });
  expect(range).toEqual([206, 100]);
  await page.click("#start");
  for (const key of ["1", "2", "3"]) await page.keyboard.press(key);
  await page.waitForFunction(
    () => document.querySelector<HTMLVideoElement>("video")!.currentTime > 0.2,
  );
  await page.click("video");
  await page.reload();
  await expect(page.locator("#hits")).toHaveText("1");
});
