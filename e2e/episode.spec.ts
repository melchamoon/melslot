import { acceptAward, previewFilm } from "./award-controls.ts";
import { forceNext } from "./debug.ts";
import { test, expect } from "./fixtures.ts";
import { listenForAudio } from "./observe.ts";

test("金色のリザルトで2人の掛け合いを映像に合わせ、図鑑では字幕を付けて再生できる", async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(listenForAudio);
  await page.goto("/");
  await forceNext(page, "episode");
  await page.click("#lowerPanel");
  for (const key of ["1", "2", "3"]) await page.keyboard.press(key);
  await acceptAward(page);
  await expect(page.locator("#count")).toContainText("300");
  await page.keyboard.press("1");
  await previewFilm(page, "episode");
  const screen = page.locator(".lcd > video");
  await expect(screen).toHaveAttribute("src", /episode\.mp4$/);
  await expect(screen).toHaveJSProperty("duration", 8);
  await expect(screen).toBeHidden({ timeout: 13000 });
  await expect(page.locator("#count")).toContainText("300");
  expect(await page.evaluate(() => window.lines.map(([text]) => text))).toEqual(
    [
      expect.stringContaining("名前見て"),
      expect.stringContaining("金ネームだよ"),
    ],
  );
  const saved = () => page.evaluate(() => localStorage.getItem("melslot.v1"));
  const before = await saved();
  await page.click("#menu");
  await page.click("#story");
  await page.click("#theater");
  await page.click('[data-clip="episode"]');
  await expect(page.locator("#caption")).toContainText("名前見て");
  await expect(page.locator("#caption")).toContainText("金ネーム");
  await page.screenshot({
    path: "test-results/" + testInfo.project.name + "/gold.png",
  });
  await page.click("#screening");
  await expect(page.locator("#again")).toBeEnabled();
  await expect(page.locator("#caption")).toBeEmpty();
  expect(await saved()).toEqual(before);
  expect(errors).toEqual([]);
});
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
