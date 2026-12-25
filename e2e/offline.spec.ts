import {
  observeBank,
  expectBank,
  expectOfflineAward,
  expectOfflineSingle,
} from "./sample-bank.ts";
import { productionURL } from "./ports.ts";
import { aimReel } from "./aim-reel.ts";
import { test, expect } from "./fixtures.ts";
test("通信がなくてもリロードして動画付きでプレイ", async ({
  page,
  context,
}) => {
  // キャッシュの初期構築と複数回の再読込を含め、実時間で20G以上を遊技する。
  // 本番版は1Gごとに約4秒のウェイトがかかる。
  test.setTimeout(240_000);
  // A natural middle cherry with a DUAL DRIVE follow-up, without any debug UI.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await observeBank(page);
  await page.addInitScript(() => {
    Math.random = () => 0;
  });
  await test.step("初回読込とオフラインキャッシュの準備", async () => {
    await page.goto(productionURL);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    // The page is the last file to be saved.
    const saved = () =>
      page.evaluate(async () => {
        const found: string[] = [];
        for (const name of await caches.keys())
          for (const { url } of await (await caches.open(name)).keys())
            found.push(url);
        return found.some((url) => url.includes("/index.html?"));
      });
    await expect.poll(saved, { timeout: 40_000 }).toBe(true);
  });

  await page.click("#menu");
  await expect(page.locator("[data-draw], #auto, #setting")).toHaveCount(0);
  await page.click("#ok");
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator("#queued, #debugPanel")).toHaveCount(0);
  const range = await page.evaluate(async () => {
    const response = await fetch("./assets/stage-duo.mp4", {
      headers: { Range: "bytes=0-99" },
    });
    return [response.status, (await response.arrayBuffer()).byteLength];
  });
  expect(range).toEqual([206, 100]);
  await page.click("#lowerPanel");
  for (const i of [0, 1, 2]) await aimReel(page, i);
  await test.step("再読込を挟んでDUAL DRIVEのイラストと専用曲を確認", () =>
    expectOfflineAward(page));
  await test.step("再読込後に日常から特訓場・練習まで音源を確認", () =>
    expectBank(page));
  await test.step("オフラインで引き継ぎ、赤7シングルを判定して専用曲を再生", () =>
    expectOfflineSingle(page));
});
