import { finishReveal } from "./award-controls.ts";
import { forceNext, openDebug } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
test("字幕は初期状態で表示し、音量に影響されずスキップで消える", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await page.click("#sound");
  await openDebug(page, "films");
  await page.click('[data-preview="live"]');
  const line = page.locator("#filmLine");
  await expect(line).toBeVisible();
  await expect(line).toContainText("届け、二人の音");
  // Keep the first subtitle on screen while a slow runner captures it.
  await page.locator(".lcd > video").evaluate((film: HTMLVideoElement) => {
    film.playbackRate = 0.25;
  });
  await page.screenshot({
    path: "test-results/" + info.project.name + "/subtitles.png",
  });
  expect(await line.evaluate((el) => el.scrollWidth === el.clientWidth)).toBe(
    true,
  );
  await page.click("#sound");
  await expect(line).toBeVisible();
  await page.click("#sound");
  await expect(line).toBeVisible();
  await page.click("#lowerPanel");
  await expect(line).toBeEmpty();
  await expect(page.locator("#games")).toHaveText("0");
  await forceNext(page, "cz");
  await page.click("#lowerPanel");
  for (const key of ["1", "2", "3"]) await page.keyboard.press(key);
  // The next lever reveals the session award.
  await page.click("#lowerPanel");
  await expect(page.locator("#reels")).toHaveAttribute("aria-busy", "true");
  await finishReveal(page);
  await expect(page.locator("#awardArt")).toContainText("セッション");
});
test("フィナーレの掛け合いは音を出して遊ぶときも字幕を常時表示できる", async ({
  page,
}, info) => {
  await page.goto("/");
  await page.reload();
  await openDebug(page, "films");
  await page.click('[data-preview="finale"]');
  const line = page.locator("#filmLine");
  await expect(line).toBeVisible();
  await expect(line).toContainText("ナギ、あの曲さ……");
  await expect(line).toContainText("あの曲！！", { timeout: 11600 });
  await expect(line).toHaveClass("above");
  await page.screenshot({
    path: "test-results/" + info.project.name + "/topline.png",
  });
  await expect(line).toBeEmpty();
});
