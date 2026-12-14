import { acceptAward, previewFilm } from "./award-controls.ts";
import type { Locator, Page } from "@playwright/test";
import { forceNext } from "./debug.ts";
import { expect, test } from "./fixtures.ts";

// Verify exact cuts independent of decoding speed. Do not pause the element
// before play() has resolved, otherwise the browser rejects that play request.
async function hold(video: Locator, at: number) {
  await expect(video).toBeVisible();
  await video.evaluate(async (v: HTMLVideoElement, time) => {
    if (v.currentTime === 0 && !v.paused)
      await new Promise<void>((done) => {
        v.addEventListener("timeupdate", () => done(), { once: true });
      });
    v.pause();
    v.currentTime = time;
  }, at);
}
async function roll(page: Page, flag: string) {
  await forceNext(page, flag);
  await page.click("#lowerPanel");
  for (const k of "123") await page.keyboard.press(k);
}
test("楽曲名は字幕オフでも表示。スキップ時と演出図鑑を閉じたときは消える", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await page.click("#menu");
  await page.selectOption("#subtitles", "off");
  await page.click("#ok");
  await roll(page, "songGuitar");
  await expect(page.locator(".lcd > video")).toBeHidden();
  await page.click("#lowerPanel");
  const title = page.locator(".filmTitle b");
  const video = page.locator(".lcd > video");
  await hold(video, 1.48);
  await expect(title).toHaveText("群青リフレイン");
  await expect(page.locator("#filmLine")).toBeHidden();
  await page.click("#lowerPanel");
  await expect(page.locator(".filmTitle")).toHaveCount(0);
  await expect(page.locator("#stage")).toContainText("群青リフレイン");
  for (const k of "123") await page.keyboard.press(k);
  await page.click("#menu");
  await page.click("#story");
  await page.click("#theater");
  await page.click('[data-clip="guitar"]');
  await hold(page.locator("#screening"), 1.52);
  await expect(page.locator(".preview .filmTitle b")).toHaveText(
    "群青リフレイン",
  );
  await expect(page.locator("#caption")).toBeEmpty();
  await page.click("#back");
  await expect(page.locator(".filmTitle")).toHaveCount(0);
});
test("字幕は現在のカットだけを表示し、終盤のタイトルに重ねない", async ({
  page,
}) => {
  await page.goto("/");
  await previewFilm(page, "legend");
  const video = page.locator(".lcd > video");
  const title = page.locator(".filmTitle b");
  const caption = page.locator("#filmLine");
  await hold(video, 8.8);
  await expect(title).toHaveText("DUAL DRIVE");
  await expect(caption).toContainText("ドライブ");
  const head = await caption.boundingBox();
  const tail = await title.boundingBox();
  expect(head && tail && head.y + head.height < tail.y).toBe(true);
  await hold(video, 2.55);
  await expect(title).toBeHidden();
  await expect(caption).toContainText("受け取った");
  await expect(caption).not.toHaveClass(/above/);
  await video.click();
  await expect(caption).toBeEmpty();
  await expect(page.locator(".filmTitle")).toHaveCount(0);
});
test("無音デモのロゴは最終カットのみ。下パネル1回で消えてそのまま回転", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.setTimeout = new Proxy(window.setTimeout, {
      apply(timeout, scope, args) {
        if (args[1] === 15000) args[1] = 300;
        return Reflect.apply(timeout, scope, args);
      },
    });
  });
  await page.goto("/");
  const video = page.locator(".lcd video.attract");
  await hold(video, 13.8);
  await expect(page.locator(".filmTitle")).toBeHidden();
  await hold(video, 14.8);
  const logo = page.locator(".filmTitle");
  await expect(logo.locator("b")).toHaveText("スマスロめるちゃも");
  await expect(logo.locator("small")).toHaveText("金ネームへの道");
  await expect(logo).toHaveText(await page.title());
  await expect(page.locator("#filmLine")).toBeEmpty();
  await page.click("#lowerPanel");
  await expect(video).toHaveCount(0);
  await expect(page.locator(".filmTitle")).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(3);
});
test("長い会話と二人同時のセリフは本人の顔を表示し、図鑑の字幕とともに消える", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await roll(page, "legend");
  await acceptAward(page);
  await page.keyboard.press("1");
  await previewFilm(page, "legend");
  const line = page.locator("#filmLine");
  const movie = page.locator(".lcd > video");
  await hold(movie, 0.76);
  await expect(line).toContainText("合図を送るよ");
  await expect(line.locator("img")).toHaveAttribute("alt", "めるちゃも");
  const bounds = await line.evaluate((el) => {
    const text = el.getBoundingClientRect();
    const first = el.querySelector("b")!.getBoundingClientRect();
    const lcd = el.closest(".lcd")!.getBoundingClientRect();
    return (
      first.left > lcd.left &&
      first.right < text.left &&
      text.right < lcd.right &&
      Math.max(text.bottom, first.bottom) < lcd.bottom
    );
  });
  expect(bounds).toBe(true);
  await movie.click();
  await expect(line).toBeEmpty();
  await page.click("#menu");
  await page.click("#story");
  await page.click("#theater");
  await page.click('[data-clip="legend"]');
  const preview = page.locator("#screening");
  await hold(preview, 0.76);
  const words = page.locator("#caption");
  await expect(words.locator("img")).toHaveAttribute("alt", "めるちゃも");
  await hold(preview, 2.5);
  await expect(words.locator("img")).toHaveAttribute("alt", "ナギ");
  await preview.click();
  await expect(words).toBeEmpty();
  await page.click("#panel .close-button");
  await previewFilm(page, "finale");
  await expect(line).toContainText("花火");
  await hold(movie, 11.86);
  await expect(line.locator("img")).toHaveCount(2);
  const names = await line
    .locator("img")
    .evaluateAll((els: HTMLImageElement[]) => els.map((img) => img.alt));
  expect(names).toEqual(["めるちゃも", "ナギ"]);
  await movie.click();
  await expect(line).toBeEmpty();
});
