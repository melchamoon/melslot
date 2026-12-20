import { test, expect } from "./fixtures.ts";
import { openDebug } from "./debug.ts";
import { listenForAudio } from "./observe.ts";

test("重い端末で最初のフレームが遅れても、表示中の字幕を取りこぼさない", async ({
  page,
}) => {
  await listenForAudio(page);
  await page.goto("/");
  await openDebug(page, "films");
  await page.evaluate(() => {
    const request = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback: FrameRequestCallback) => {
      const frame: FrameRequestCallback = (now) => {
        const film = document.querySelector<HTMLVideoElement>(".lcd > video");
        if (film && !film.hidden && film.currentTime < 1.62) request(frame);
        else callback(now);
      };
      return request(frame);
    };
  });
  await page.click('[data-preview="finale"]');
  await expect(page.locator("#filmLine")).toContainText("ナギ、あの曲さ");
  await expect
    .poll(() => page.evaluate(() => window.lines.map(([text]) => text)))
    .toContain("ナギ、あの曲さ……");
  await page.click(".lcd > video");
  await expect(page.locator("#filmLine")).toBeEmpty();
});
