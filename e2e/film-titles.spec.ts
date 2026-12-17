import { acceptAward, pauseAwardClock, previewFilm } from "./award-controls.ts";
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
test("楽曲名を表示し、スキップ時に消える", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await page.click("#menu");
  await page.click("#ok");
  await roll(page, "songGuitar");
  await expect(page.locator(".lcd > video")).toBeHidden();
  // The intro leaves by itself after 1.1 s. A slow WebKit can spend that
  // long waiting for a stable target, so hold the timer for the skip.
  await pauseAwardClock(page);
  await page.click("#lowerPanel");
  const title = page.locator(".challenge-title b");
  await expect(page.locator(".lcd > video")).toBeHidden();
  await expect(title).toHaveText("群青リフレイン");
  await expect(page.locator("#filmLine")).toBeHidden();
  await page.click(".lcd > .challenge-intro");
  await expect(title).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator("#stage")).toContainText("群青リフレイン");
});

for (const flag of ["songDrum", "songGuitar", "songDuo"]) {
  test(`${flag}の曲名と期待度は上部の情報とセリフの間に横並びで出る`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto("/");
    await page.click("#menu");
    await page.click("#ok");
    await roll(page, flag);
    const layout = await page.evaluate(() => {
      document.querySelector<HTMLButtonElement>("#lowerPanel")!.click();
      const box = (selector: string) =>
        document.querySelector(selector)!.getBoundingClientRect();
      const title = box(".challenge-title");
      const name = box(".challenge-title b");
      const stars = box(".challenge-title span");
      const speech = box(".lyric");
      const face = box(".lyric [data-speaker]");
      return {
        belowHeader:
          title.top >
          Math.max(
            box("#stage").bottom,
            box("#songSteps").bottom,
            box("#count").bottom,
          ),
        aboveSpeech: title.bottom < Math.min(speech.top, face.top),
        sideBySide:
          name.right < stars.left &&
          name.top < stars.bottom &&
          stars.top < name.bottom,
      };
    });
    expect(layout).toEqual({
      belowHeader: true,
      aboveSpeech: true,
      sideBySide: true,
    });
  });
}

test("字幕を現在のカットに合わせ、最終カット前の題字は隠す", async ({
  page,
}) => {
  await page.goto("/");
  await previewFilm(page, "finale");
  const video = page.locator(".lcd > video");
  const title = page.locator(".filmTitle b");
  const caption = page.locator("#filmLine");
  await hold(video, 10.99);
  await expect(caption).toContainText("もっと高く");
  await expect(title).toBeHidden();
  await hold(video, 3.55);
  await expect(title).toBeHidden();
  await expect(caption).toContainText("最後みたい");
  await expect(caption).not.toHaveClass(/above/);
  await video.click();
  await expect(caption).toBeEmpty();
  await expect(page.locator(".filmTitle")).toHaveCount(0);
});
test("無音デモのロゴは最終カットのみ。下パネル1回で消えてそのまま回転", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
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
  await expect(logo.locator("b")).toHaveText("スロットめるちゃも");
  await expect(logo.locator("small")).toHaveText("～ここから、セッション！～");
  await expect(logo).toHaveText(await page.title());
  await expect
    .poll(() =>
      logo.locator("small").evaluate(async (subtitle) => {
        await document.fonts.ready;
        const lcd = subtitle.closest(".lcd")!.getBoundingClientRect();
        const line = subtitle.getBoundingClientRect();
        return line.left >= lcd.left && line.right <= lcd.right;
      }),
    )
    .toBe(true);
  await expect(page.locator("#filmLine")).toBeEmpty();
  await page.click("#lowerPanel");
  await expect(video).toHaveCount(0);
  await expect(page.locator(".filmTitle")).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(3);
});
test("長い会話と二人同時のセリフは本人の顔を表示し、スキップ時に消える", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await roll(page, "legend");
  await acceptAward(page);
  await page.keyboard.press("1");
  await previewFilm(page, "finale");
  const line = page.locator("#filmLine");
  const movie = page.locator(".lcd > video");
  await hold(movie, 1.76);
  await expect(line).toContainText("花火");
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
  await hold(movie, 3.5);
  await expect(line.locator("img")).toHaveAttribute("alt", "ナギ");
  await movie.click();
  await expect(line).toBeEmpty();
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
