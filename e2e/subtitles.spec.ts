import { forceNext, openDebug } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
test("字幕は初期状態で表示し、音量に影響されずスキップで消える", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await page.click("#sound");
  await page.click("#menu");
  await expect(page.locator("#subtitles")).toHaveValue("on");
  await page.click("#ok");
  await openDebug(page, "films");
  await page.click('[data-preview="episode"]');
  const line = page.locator("#filmLine");
  await expect(line).toBeVisible();
  await expect(line).toContainText("名前見て");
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
  await forceNext(page, "episode");
  await page.click("#lowerPanel");
  for (const key of ["1", "2", "3"]) await page.keyboard.press(key);
  // The gallery entry becomes public when the next lever reveals the award.
  await page.click("#lowerPanel");
  await expect(page.locator("#reels")).toHaveAttribute("aria-busy", "true");
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator("#awardArt")).toContainText("EPISODE");
  await page.click("#menu");
  await page.selectOption("#subtitles", "off");
  await page.click("#ok");
  await page.reload();
  await page.click("#menu");
  await expect(page.locator("#subtitles")).toHaveValue("off");
  await page.click("#ok");
  await page.click("#menu");
  await page.click("#story");
  await page.click("#theater");
  await page.click('[data-clip="episode"]');
  await expect(page.locator("#caption")).toContainText("名前見て");
});
test("プレミアの掛け合いは音を出して遊ぶときも字幕を常時表示できる", async ({
  page,
}, info) => {
  await page.goto("/");
  await page.click("#menu");
  await page.selectOption("#subtitles", "on");
  await page.click("#ok");
  await page.reload();
  await openDebug(page, "films");
  await page.click('[data-preview="legend"]');
  const line = page.locator("#filmLine");
  await expect(line).toBeVisible();
  await expect(line).toContainText("合図");
  await expect(line).toContainText("ドライブ", { timeout: 11600 });
  await expect(line).toHaveClass("above");
  await page.screenshot({
    path: "test-results/" + info.project.name + "/topline.png",
  });
  await expect(line).toBeEmpty();
});
