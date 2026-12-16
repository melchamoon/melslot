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
  await expect(page.locator("#auto")).toHaveAttribute("aria-pressed", "false");
  await forceNext(page, "orderBell");
  await page.click("#lowerPanel");
  await expect(film).toBeVisible({ timeout: 6000 });
  await expect(page.locator("#auto")).toHaveAttribute("aria-pressed", "false");
  const game = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("melslot.v2")!).s);
  const live = await game();
  expect(live.finales).toBe(1);
  expect(live.mode).toBe("finale");
  expect(live.left).toBe(1);
  expect(live.spin.nav).toBeNull();
  await expect(page.locator(".stops button[data-nav]")).toHaveCount(0);
  await expect(page.locator("#bonusOrder")).toBeHidden();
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
  const title = page.locator('.filmTitle[data-film="finale"] b');
  const checkStill = async () => {
    expect(
      await title.evaluate((el) => {
        const text = el.getBoundingClientRect();
        const lcd = el.closest(".lcd")!.getBoundingClientRect();
        return text.left >= lcd.left && text.right <= lcd.right;
      }),
    ).toBe(true);
    await expect(title).toBeVisible();
    await expect(page.locator('.filmTitle[data-film="finale"]')).toHaveText(
      "NEXT STAGE",
    );
    await expect(page.locator("#filmLine")).toContainText(
      "もっと高く、もっと遠くへ！",
    );
    await expect(page.locator("#stage")).toBeHidden();
    await expect(page.locator("#count")).toBeHidden();
  };
  await expect(title).toBeVisible({ timeout: 15000 });
  await expect(film).toHaveJSProperty("paused", true);
  await hide(true);
  await hide(false);
  await expect(film).toHaveJSProperty("paused", true);
  await checkStill();
  await page.screenshot({
    path: "test-results/" + info.project.name + "/finale.png",
    animations: "disabled",
  });
  const played = await page.evaluate(() => window.filmEvents);
  expect(played.some(([d]) => Math.abs(d - 25.6) < 0.2)).toBe(true);
  expect(await page.evaluate(() => window.lines.map(([text]) => text))).toEqual(
    expect.arrayContaining([
      "ナギ、花火だよっ！",
      "あ、今の音、あの曲の最後みたい。",
      "次は、どこまで行こうか？",
      "せーの！",
      "もっと高く、もっと遠くへ！",
    ]),
  );
  await page.reload();
  await checkStill();
  expect((await game()).games).toBe(1);
  await page.click("#data");
  await expect(page.locator("#panel")).toContainText("次の完走まで");
  await expect(
    page.getByText("フィナーレ", { exact: true }).locator("..").locator("dd"),
  ).toHaveText("1 回");
  await page.keyboard.press("Escape");
  await expect(film).toBeHidden();
  for (const i of [2, 0, 1]) await page.locator(".stops button").nth(i).click();
  expect(await game()).toMatchObject({
    games: 2,
    coins: 509,
    mode: "finale",
    left: 0,
  });
  await checkStill();
  await page.reload();
  await checkStill();
  await forceNext(page, "miss");
  await page.click("#lowerPanel");
  await expect(title).toHaveCount(0);
  await expect(page.locator("#filmLine")).toBeEmpty();
  expect(await game()).toMatchObject({ mode: "rush", upper: true, left: 50 });
  await expect(page.locator("#count")).toHaveText("残り 50 G");
  await expect
    .poll(() => page.evaluate(() => window.filmEvents.at(-1)?.[0]), {
      timeout: 10000,
    })
    .toBeCloseTo(2716750 / 44100, 4);
  expect(errors).toEqual([]);
});
