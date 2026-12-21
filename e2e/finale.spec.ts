import { visibility } from "./visibility.ts";
import { openDebug, forceNext, toggleAuto } from "./debug.ts";
import { listenForAudio } from "./observe.ts";
import { test, expect } from "./fixtures.ts";
test("完走は動画の終了前に保存。離席で一時停止し、字幕付き映像の後に上位50Gへ戻る", async ({
  page,
}, info) => {
  test.setTimeout(90000);
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await listenForAudio(page);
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
    page.evaluate(() => JSON.parse(window.testSave.getItem("melslot.v3")!).s);
  const live = await game();
  expect(live.finales).toBe(1);
  expect(live.mode).toBe("finale");
  expect(live.left).toBe(10);
  expect(live.spin.nav).toHaveLength(3);
  await expect(page.locator(".stops button[data-nav]")).toHaveCount(3);
  await expect(page.locator("#bonusOrder")).toBeVisible();
  await expect(page.locator("#stage")).toHaveText("ENDING");
  await expect(page.locator("#count")).toHaveText("LAST 9G");
  await page.waitForFunction(
    () =>
      document.querySelector<HTMLVideoElement>(".lcd>video")!.currentTime >
      0.22,
  );
  await visibility(page, true);
  const stopTime = await film.evaluate((v: HTMLVideoElement) => v.currentTime);
  await page.waitForTimeout(460);
  expect(
    await film.evaluate((v: HTMLVideoElement) => v.currentTime),
  ).toBeCloseTo(stopTime, 1);
  await visibility(page, false);
  await page.waitForFunction(
    () =>
      document.querySelector<HTMLVideoElement>(".lcd>video")!.currentTime >
      1.88,
  );
  const dialogue = page.locator("#filmLine:not(.above):not(:empty)");
  await expect(dialogue).toBeVisible();
  const subtitleBottom = await dialogue.evaluate(
    (el) => getComputedStyle(el).bottom,
  );
  await page.screenshot({
    path: "test-results/" + info.project.name + "/fireworks.png",
  });
  for (const i of live.spin.nav)
    await page.locator(".stops button").nth(i).click();
  await expect(page.locator("#count")).toHaveText("LAST 9G");
  await expect(page.locator("#bonusOrder")).toBeHidden();
  await expect(dialogue).toHaveCSS("bottom", subtitleBottom);
  const before = await film.evaluate((v: HTMLVideoElement) => v.currentTime);
  await forceNext(page, "orderBell");
  await page.click("#lowerPanel");
  await expect(page.locator("#count")).toHaveText("LAST 8G");
  expect(
    await film.evaluate((v: HTMLVideoElement) => v.currentTime),
  ).toBeGreaterThan(before);
  const second = await game();
  for (const i of second.spin.nav)
    await page.locator(".stops button").nth(i).click();
  const titleBox = page.locator('.filmTitle[data-film="finale"]');
  const title = titleBox.locator("b");
  const loop = page.locator("#backdrop > video.finaleLoop");
  const loopTime = () => loop.evaluate((v: HTMLVideoElement) => v.currentTime);
  const checkStill = async () => {
    expect(
      await title.evaluate((el) => {
        const text = el.getBoundingClientRect();
        const lcd = el.closest(".lcd")!.getBoundingClientRect();
        return text.left >= lcd.left && text.right <= lcd.right;
      }),
    ).toBe(true);
    await expect(title).toBeVisible();
    await expect(titleBox).toHaveText("NEXT STAGE");
    await expect(titleBox).toHaveCSS("bottom", "0px");
    // The quiet wide shot replaces the shout. Only NEXT STAGE stays.
    await expect(page.locator("#filmLine")).toBeEmpty();
    await expect(loop).toHaveCount(1);
    await expect(loop).toHaveAttribute("src", /finale-loop\.mp4$/);
    await expect(loop).toHaveJSProperty("muted", true);
    await expect(loop).toHaveJSProperty("loop", true);
    // A locked camera: the stage drift and its spotlights never move the loop.
    await expect(page.locator(".lcd")).not.toHaveAttribute("data-stage-pan");
    const from = await loopTime();
    await expect.poll(loopTime).not.toBe(from);
    await expect(page.locator("#stage")).toHaveText("ENDING");
    await expect(page.locator("#stage")).toBeVisible();
    await expect(page.locator("#count")).toBeVisible();
  };
  await expect(title).toBeVisible({ timeout: 15000 });
  await expect(film).toHaveJSProperty("ended", true);
  await expect(film).toHaveJSProperty("paused", true);
  // The close-up holds the shout, then dissolves into the wide loop.
  await expect(page.locator("#filmLine")).toContainText("あの曲！！");
  await expect(film).toHaveAttribute("data-leaving", "", { timeout: 6000 });
  await expect(film).toHaveCSS("opacity", "0");
  await checkStill();
  await visibility(page, true);
  await expect(loop).toHaveJSProperty("paused", true);
  await visibility(page, false);
  await expect(film).toHaveJSProperty("paused", true);
  await checkStill();
  await page.screenshot({
    path: "test-results/" + info.project.name + "/finale.png",
    animations: "disabled",
  });
  const played = await page.evaluate(() => window.filmEvents);
  expect(played.some(([d]) => Math.abs(d - 155.2) < 0.2)).toBe(true);
  expect(await page.evaluate(() => window.lines.map(([text]) => text))).toEqual(
    expect.arrayContaining([
      "ナギ、あの曲さ……",
      "うん。もう、怖くない？",
      "ううん、終わってほしくなかった！",
      "次のライブ、一曲目は？",
      "せーのっ！",
      "あの曲！！",
    ]),
  );
  await forceNext(page, "orderBell");
  await page.click("#lowerPanel");
  await expect(page.locator("#count")).toHaveText("LAST 7G");
  await expect(film).toBeVisible();
  await expect(film).toHaveJSProperty("ended", true);
  await expect(page.locator("#bonusOrder")).toBeVisible();
  await checkStill();
  const third = await game();
  for (const i of third.spin.nav)
    await page.locator(".stops button").nth(i).click();
  await checkStill();
  await page.reload();
  await checkStill();
  expect((await game()).games).toBe(4);
  await page.click("#data");
  await expect(page.locator("#panel")).toContainText("次の完走まで");
  await expect(
    page.getByText("フィナーレ", { exact: true }).locator("..").locator("dd"),
  ).toHaveText("1 回");
  await page.keyboard.press("Escape");
  await expect(film).toBeHidden();
  for (let left = 6; left >= 0; left--) {
    await forceNext(page, "orderBell");
    await page.click("#lowerPanel");
    await expect(page.locator("#count")).toHaveText("LAST " + left + "G");
    const current = await game();
    for (const i of current.spin.nav)
      await page.locator(".stops button").nth(i).click();
    await expect(page.locator("#count")).toHaveText("LAST " + left + "G");
    await checkStill();
  }
  expect(await game()).toMatchObject({
    games: 11,
    mode: "finale",
    left: 0,
  });
  await checkStill();
  await page.reload();
  await checkStill();
  await forceNext(page, "miss");
  await page.click("#lowerPanel");
  await expect(title).toHaveCount(0);
  await expect(loop).toHaveCount(0);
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
