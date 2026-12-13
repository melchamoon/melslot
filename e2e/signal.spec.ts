import { forceNext } from "./debug.ts";
import { test, expect } from "./fixtures.ts";
test("先バレと一発告知の点灯はリロードで復元し第三停止で消灯する", async ({
  page,
}, info) => {
  await page.goto("/");
  await page.click("#fast");
  for (const [mode, flag, lamp] of [
    ["early", "prelude", "headsUp"],
    ["win", "blue", "victory"],
  ] as const) {
    await page.click("#menu");
    await page.selectOption("#signal", mode);
    await page.selectOption("#moviesMode", "off");
    await page.click("#ok");
    await forceNext(page, flag);
    await page.click("#start");
    const led = page.locator("#signalLamp");
    await expect(led).toHaveAttribute("data-light", lamp);
    await expect(led).toBeVisible();
    await page.keyboard.press("1");
    await page.reload();
    await expect(led).toBeVisible();
    await expect(led).toHaveAttribute("data-light", lamp);
    await page.keyboard.press("2");
    await page.waitForTimeout(360);
    await page.screenshot({
      path: "test-results/" + info.project.name + "/" + mode + ".png",
    });
    await page.keyboard.press("3");
    await expect(led).toBeHidden();
  }
});
test("AT中の選曲を保存し、通常に戻したときも映像をBPMに同期", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.goto("/");
  await page.click("#fast");
  await page.click("#menu");
  await page.selectOption("#setlist", "cz");
  await page.click("#ok");
  await forceNext(page, "top");
  await page.click("#start");
  for (const n of "123") await page.keyboard.press(n);
  await page.click(".lcd>video");
  const bg = page.locator("#backdrop video");
  await expect(bg).toHaveClass(/ready/);
  const rate = () =>
    bg.evaluate((video: HTMLVideoElement) => video.playbackRate);
  expect(await rate()).toBeCloseTo(1.25, 2);
  await page.reload();
  await expect(bg).toHaveClass(/ready/);
  expect(await rate()).toBeCloseTo(1.25, 2);
  await page.click("#menu");
  await expect(page.locator("#setlist")).toHaveValue("cz");
  await page.click('[data-jump="soundTitle"]');
  await page.waitForTimeout(370);
  await page.screenshot({
    path: "test-results/" + info.project.name + "/setlist.png",
  });
  await page.selectOption("#setlist", "auto");
  await page.click("#ok");
  await expect(bg).toHaveClass(/ready/);
  expect(await rate()).toBeCloseTo(1.6, 2);
  expect(errors).toEqual([]);
});
