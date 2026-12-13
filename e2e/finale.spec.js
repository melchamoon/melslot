import { test, expect } from "@playwright/test";
test("完走は動画の終了前に保存。離席で一時停止し、声と映像の後に上位50Gへ戻る", async ({
  page,
}, info) => {
  test.setTimeout(46000);
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.addInitScript(() => {
    window.filmEvents = [];
    const { start } = AudioBufferSourceNode.prototype;
    AudioBufferSourceNode.prototype.start = function (...args) {
      const d = this.buffer?.duration;
      if (d > 60 || this.loop) window.filmEvents.push([d, args[1]]);
      return start.apply(this, args);
    };
  });
  await page.goto("/");
  await page.click("#menu");
  await page.selectOption("#force", "finale");
  await page.selectOption("#autoPause", "premium");
  await page.click("#ok");
  await page.click("#auto");
  const film = page.locator(".lcd>video");
  await expect(film).toBeVisible({ timeout: 6000 });
  await expect(page.locator("#auto")).toHaveAttribute("aria-pressed", "false");
  const game = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("melslot.v1")).s);
  const live = await game();
  expect(live.movies.finale).toBe(1);
  expect(live.upper).toBe(true);
  expect(live.left).toBe(50);
  await page.waitForFunction(
    () => document.querySelector(".lcd>video").currentTime > 0.22,
  );
  const hide = (hidden) =>
    page.evaluate((h) => {
      Object.defineProperty(document, "hidden", {
        configurable: true,
        value: h,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
  await hide(true);
  const stopTime = await film.evaluate((v) => v.currentTime);
  await page.waitForTimeout(460);
  expect(await film.evaluate((v) => v.currentTime)).toBeCloseTo(stopTime, 1);
  await hide(false);
  await page.waitForFunction(
    () => document.querySelector(".lcd>video").currentTime > 1.88,
  );
  await page.screenshot({
    path: "test-results/" + info.project.name + "/fireworks.png",
  });
  await page.waitForFunction(
    () => document.querySelector(".lcd>video").currentTime > 11.92,
  );
  await page.screenshot({
    path: "test-results/" + info.project.name + "/finale.png",
  });
  await expect(film).toBeHidden();
  await expect(page.locator("#count")).toHaveText("残り 50 G");
  await expect
    .poll(() =>
      page.evaluate(() => window.filmEvents.filter(([d]) => d < 60).at(-1)[0]),
    )
    .toBeCloseTo(20, 0);
  const played = await page.evaluate(() => window.filmEvents);
  expect(played.some(([d]) => Math.abs(d - 25.6) < 0.2)).toBe(true);
  expect(played.map(([, t]) => t)).toEqual(
    expect.arrayContaining([165.328, 167.0427, 172.6907, 174.9787]),
  );
  await page.reload();
  expect((await game()).games).toBe(1);
  await page.click("#data");
  await expect(page.locator("#panel")).toContainText("次の完走まで");
  await page.keyboard.press("Escape");
  await page.click("#story");
  await page.click("#theater");
  await page.click('[data-clip="finale"]');
  await expect(page.locator("#caption")).toContainText("花火");
  await page.click("#screening");
  await page.keyboard.press("Escape");
  await expect(page.locator("#coins")).toHaveText("497");
  expect(errors).toEqual([]);
});
