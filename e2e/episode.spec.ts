import { test, expect } from "./fixtures.ts";
import { openDebug } from "./debug.ts";
import { listenForAudio } from "./observe.ts";

test("重い端末で最初のフレームが遅れても、表示中の字幕を取りこぼさない", async ({
  page,
}) => {
  await page.addInitScript(listenForAudio);
  await page.goto("/");
  await openDebug(page, "films");
  await page.evaluate(() => {
    const request = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback: FrameRequestCallback) => {
      const frame: FrameRequestCallback = (now) => {
        const film = document.querySelector<HTMLVideoElement>(".lcd > video");
        if (film && !film.hidden && film.currentTime < 0.62) request(frame);
        else callback(now);
      };
      return request(frame);
    };
  });
  await page.click('[data-preview="opening"]');
  await expect(page.locator("#filmLine")).toContainText("開店ダッシュ");
  await expect
    .poll(() => page.evaluate(() => window.lines.map(([text]) => text)))
    .toContain("開店ダッシュ、成功っ！");
  await page.click(".lcd > video");
  await expect(page.locator("#filmLine")).toBeEmpty();
});
