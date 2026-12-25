import { aimReel } from "./aim-reel.ts";
import {
  observeBank,
  expectBank,
  expectOfflineAward,
  expectOfflineSingle,
} from "./sample-bank.ts";
import { test, expect } from "./fixtures.ts";
import { pathToFileURL } from "node:url";
test("単体HTMLをローカルで開き、動画と保存を確認", async ({
  page,
  context,
}) => {
  // 動画・全曲入りの単体HTMLを複数回読み込み、実時間で20G以上を遊技する。
  // 1Gごとに約4秒のウェイトがかかる。
  // CI の WebKit は1回の読み込みに20秒近くかかる。
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on("request", (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  await context.setOffline(true);
  // A natural middle cherry pays fifteen medals and leads to the freeze movie.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await observeBank(page);
  await page.addInitScript(() => {
    Math.random = () => 0;
  });
  await test.step("単体HTMLの初回読込", () =>
    page.goto(pathToFileURL("standalone/melslot.html").href));
  const notices = page.locator("#notices");
  await expect(notices).toContainText("SIL OPEN FONT LICENSE");
  await expect(notices).toContainText("Copyright (c) 2022 Paul Miller");
  await expect(notices).not.toContainText("VOICEVOX");
  await expect(notices).not.toContainText(/melzon/i);
  await expect(notices).toContainText(
    "Red and blue sevens redesigned with Gemini",
  );
  await expect(page.locator("#coins")).toHaveText("500");
  await page
    .locator(".reel img")
    .evaluateAll((images: HTMLImageElement[]) =>
      Promise.all(images.map((img) => img.decode())),
    );
  await page.click("#menu");
  await expect(page.locator("[data-draw], #auto, #setting")).toHaveCount(0);
  await page.click("#stripGuide");
  const bars = page.locator('.strip-layout img[alt^="BAR"]');
  await expect(bars).toHaveCount(3);
  await expect(bars.first()).toHaveAttribute("src", /^blob:/);
  await expect(bars.first()).toHaveJSProperty("naturalWidth", 700);
  const symbols = page.locator(
    '.strip-layout img[alt^="BAR"], .strip-layout img[alt^="リプレイ"]',
  );
  await expect(symbols).toHaveCount(15);
  const emblems = page.locator('.strip-layout img[alt^="セッション柄"]');
  await expect(emblems).toHaveCount(7);
  await expect(emblems.first()).toHaveAttribute("src", /^blob:/);
  await expect(emblems.first()).toHaveJSProperty("naturalWidth", 512);
  await symbols.evaluateAll((images: HTMLImageElement[]) =>
    Promise.all(images.map((img) => img.decode())),
  );
  await page.click("#howtoTab");
  const guideArt = page.locator("#howto img");
  await expect(guideArt).toHaveCount(12);
  await guideArt.evaluateAll((images: HTMLImageElement[]) =>
    Promise.all(images.map((img) => img.decode())),
  );
  expect(await guideArt.first().getAttribute("src")).toMatch(/^blob:/);
  await page.click("#ok");
  await page.click("#lowerPanel");
  for (const i of [0, 1, 2]) await aimReel(page, i);
  await expect(page.locator("#pay")).toHaveText("15");
  await expect(
    page.locator(".reel:first-child > .strip:first-child > .cell:nth-child(2)"),
  ).toHaveAttribute("data-symbol", "2");
  await test.step("再読込を挟んで当選動画とボーナス曲を確認", () =>
    expectOfflineAward(page));
  await test.step("再読込後に日常から特訓場・練習まで音源を確認", () =>
    expectBank(page));
  await test.step("オフラインで引き継ぎ、赤7シングルを判定して専用曲を再生", () =>
    expectOfflineSingle(page));
  expect(errors).toEqual([]);
});
