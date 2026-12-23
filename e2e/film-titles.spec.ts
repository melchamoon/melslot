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
  // The intro leaves by itself. A slow WebKit can spend that long waiting
  // for a stable target, so hold the timer for the skip.
  await pauseAwardClock(page);
  await page.click("#lowerPanel");
  const title = page.locator(".challenge-intro b");
  await expect(page.locator(".lcd > video")).toBeHidden();
  await expect(title).toHaveText("群青リフレイン");
  await expect(page.locator("#filmLine")).toBeHidden();
  await page.click(".lcd > .challenge-intro");
  await expect(title).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator("#stage")).toContainText("群青リフレイン");
});

for (const flag of ["songDrum", "songGuitar", "songDuo"]) {
  test(`${flag}の曲名と期待度は上部の情報に重ならず、セリフは題字の後に出る`, async ({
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
      const lcd = box(".lcd");
      const name = box(".challenge-intro b");
      const stars = box(".challenge-intro span");
      return {
        belowHeader:
          name.top >
          Math.max(
            box("#stage").bottom,
            box("#songSteps").bottom,
            box("#count").bottom,
          ),
        inside:
          name.left > lcd.left &&
          name.right < lcd.right &&
          stars.bottom < lcd.bottom,
        starsBelow: stars.top >= name.bottom,
      };
    });
    expect(layout).toEqual({
      belowHeader: true,
      inside: true,
      starsBelow: true,
    });
    const speech = page.locator(".lcd > .lyric");
    await expect(speech).toBeHidden();
    await expect(page.locator(".challenge-intro")).toHaveCount(0);
    await expect(speech).toBeVisible();
    await expect(speech).not.toBeEmpty();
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
  await expect(caption).toContainText("あの曲！！");
  await expect(title).toBeHidden();
  await hold(video, 3.55);
  await expect(title).toBeHidden();
  await expect(caption).toContainText("うん。もう、怖くない？");
  await expect(caption).not.toHaveClass(/above/);
  await video.click();
  await expect(caption).toBeEmpty();
  await expect(page.locator(".filmTitle")).toHaveCount(0);
});
test("完走の会話は一人でも二人でも字幕だけを中央に表示し、スキップで消える", async ({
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
  await expect(line).toContainText("ナギ、あの曲さ……");
  const checkSubtitle = async () => {
    await expect(line.locator("*")).toHaveCount(0);
    await expect(line).toHaveCSS("text-align", "center");
    expect(
      await line.evaluate((el) => {
        const text = el.getBoundingClientRect();
        const lcd = el.closest(".lcd")!.getBoundingClientRect();
        return (
          text.left >= lcd.left &&
          text.right <= lcd.right &&
          text.top >= lcd.top &&
          text.bottom <= lcd.bottom &&
          el.scrollWidth <= el.clientWidth
        );
      }),
    ).toBe(true);
  };
  await checkSubtitle();
  await hold(movie, 3.5);
  await expect(line).toContainText("うん。もう、怖くない？");
  await checkSubtitle();
  await movie.click();
  await expect(line).toBeEmpty();
  await previewFilm(page, "finale");
  await expect(line).toContainText("ナギ、あの曲さ……");
  await hold(movie, 11.86);
  await expect(line).toContainText("あの曲！！");
  await checkSubtitle();
  await movie.click();
  await expect(line).toBeEmpty();
});
