import { observeBank, expectBank } from "./sample-bank.ts";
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
  // A natural middle cherry pays two medals and leads to the freeze movie.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(observeBank);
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
  await page.click("#stripGuide");
  await expect(page.locator(".strip-layout .bar-label")).toHaveText([
    "スマスロめるちゃも",
    "スマスロめるちゃも",
    "スマスロめるちゃも",
  ]);
  const symbols = page.locator(
    '.strip-layout img[alt^="BAR"], .strip-layout img[alt^="リプレイ"]',
  );
  await expect(symbols).toHaveCount(15);
  await symbols.evaluateAll((images: HTMLImageElement[]) =>
    Promise.all(images.map((img) => img.decode())),
  );
  await page.click("#backToMenu");
  await page.click("#ok");
  await page.click("#lowerPanel");
  for (const k of ["1", "2", "3"]) await page.keyboard.press(k);
  await expect(page.locator("#pay")).toHaveText("2");
  await expect(
    page.locator(".reel:first-child > .strip:first-child > .cell:nth-child(2)"),
  ).toHaveAttribute("data-symbol", "2");
  await page.waitForFunction(
    () => document.querySelector<HTMLVideoElement>("video")!.currentTime > 0.1,
  );
  await page.click("video");
  await page.reload();
  await expect(page.locator("#hits")).toHaveText("1");
  await expect(page.locator("#coins")).toHaveText("499");
  await page.click("#menu");
  await page.click("#story");
  await page
    .locator(".chapter img")
    .evaluateAll((images: HTMLImageElement[]) =>
      Promise.all(images.map((img) => img.decode())),
    );
  await page.getByRole("button", { name: "閉じる", exact: true }).click();
  await expectBank(page);
  expect(errors).toEqual([]);
});
