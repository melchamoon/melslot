import { test, expect } from "./fixtures.ts";
import { listenForAudio } from "./observe.ts";

test("重い端末で最初のフレームが遅れても、表示中の字幕を取りこぼさない", async ({
  page,
}) => {
  await page.addInitScript(listenForAudio);
  await page.goto("/");
  await page.click("#menu");
  await page.click("#story");
  await page.evaluate(() => {
    const request = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback: FrameRequestCallback) => {
      const frame: FrameRequestCallback = (now) => {
        const film = document.querySelector<HTMLVideoElement>("#screening");
        if (film && !film.hidden && film.currentTime < 0.62) request(frame);
        else callback(now);
      };
      return request(frame);
    };
  });
  await page.click("#opening");
  await expect(page.locator("#caption")).toContainText("開店ダッシュ");
  await expect
    .poll(() => page.evaluate(() => window.lines.map(([text]) => text)))
    .toContain("開店ダッシュ、成功っ！");
  await page.click("#screening");
  await expect(page.locator("#caption")).toBeEmpty();
});
