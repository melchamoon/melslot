import { openDebug, forceNext, toggleAuto } from "./debug.ts";
import { listenForAudio } from "./observe.ts";
import { test, expect } from "./fixtures.ts";
test("完走は動画の終了前に保存。離席で一時停止し、字幕付き映像の後に上位50Gへ戻る", async ({
  page,
}, info) => {
  test.setTimeout(46000);
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.addInitScript(listenForAudio);
  await page.goto("/");
  await forceNext(page, "finale");
  await openDebug(page, "run");
  await page.selectOption("#autoPause", "premium");
  await toggleAuto(page);
  const film = page.locator(".lcd>video");
  await expect(film).toBeVisible({ timeout: 6000 });
  await expect(page.locator("#auto")).toHaveAttribute("aria-pressed", "false");
  const game = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("melslot.v1")!).s);
  const live = await game();
  expect(live.movies.finale).toBe(1);
  expect(live.upper).toBe(true);
  expect(live.left).toBe(50);
  await page.waitForFunction(
    () =>
      document.querySelector<HTMLVideoElement>(".lcd>video")!.currentTime >
      0.22,
  );
  const hide = (hidden: boolean) =>
    page.evaluate((h) => {
      Object.defineProperty(document, "hidden", {
        configurable: true,
        value: h,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
  await hide(true);
  const stopTime = await film.evaluate((v: HTMLVideoElement) => v.currentTime);
  await page.waitForTimeout(460);
  expect(
    await film.evaluate((v: HTMLVideoElement) => v.currentTime),
  ).toBeCloseTo(stopTime, 1);
  await hide(false);
  await page.waitForFunction(
    () =>
      document.querySelector<HTMLVideoElement>(".lcd>video")!.currentTime >
      1.88,
  );
  await page.screenshot({
    path: "test-results/" + info.project.name + "/fireworks.png",
  });
  await page.waitForFunction(
    () =>
      document.querySelector<HTMLVideoElement>(".lcd>video")!.currentTime >
      11.92,
  );
  await page.screenshot({
    path: "test-results/" + info.project.name + "/finale.png",
  });
  await expect(film).toBeHidden();
  await expect(page.locator("#count")).toHaveText("残り 50 G");
  await expect
    .poll(() =>
      page.evaluate(
        () => window.filmEvents.filter(([d]) => d < 60).at(-1)?.[0],
      ),
    )
    .toBeCloseTo(20, 0);
  const played = await page.evaluate(() => window.filmEvents);
  expect(played.some(([d]) => Math.abs(d - 25.6) < 0.2)).toBe(true);
  expect(await page.evaluate(() => window.lines.map(([text]) => text))).toEqual(
    expect.arrayContaining([
      "ナギ、花火だよっ！",
      "あ、今の音、あの曲の最後みたい。",
      "明日の一曲目は？",
      "雨上がりのパレード！",
    ]),
  );
  await page.reload();
  expect((await game()).games).toBe(1);
  await page.click("#data");
  await expect(page.locator("#panel")).toContainText("次の完走まで");
  await page.keyboard.press("Escape");
  await page.click("#menu");
  await page.click("#story");
  await page.click("#theater");
  await page.click('[data-clip="finale"]');
  await expect(page.locator("#caption")).toContainText("花火");
  await page.click("#screening");
  await page.keyboard.press("Escape");
  await expect(page.locator("#coins")).toHaveText("497");
  expect(errors).toEqual([]);
});
