import { choose, openDebug } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { savedGame } from "./save.ts";
import { flightView, skyView, stageReady } from "./sky-stage.ts";

test("「ボーナス」タブから青7揃いへ移り、次のレバーで STAR MINE が始まる。元の遊技にも戻せる", async ({
  page,
}) => {
  await page.goto("/");
  const stage = page.locator(skyView);
  const tile = page.locator("#skyStart");
  const { games } = await savedGame(page);
  // The second press takes over from a stage that is still playing.
  for (let round = 0; round < 2; round++) {
    await openDebug(page, "bonus");
    await tile.click();
    await expect(tile).toHaveAttribute("aria-pressed", "true");
    await expect(stage).toBeHidden();
    await expect(page.locator("#judgeView")).toHaveAttribute(
      "data-step",
      "seven",
    );
    await stageReady(page);
    if (round) break;
    await page.click("#lowerPanel");
    await expect(stage).toBeVisible();
    expect((await savedGame(page)).amount).toMatchObject({
      games: 0,
      value: 0,
    });
    await page.keyboard.press("1");
  }
  await openDebug(page, "bonus");
  await page.click("#undoReset");
  await expect(tile).toHaveAttribute("aria-pressed", "true");
  const back = await savedGame(page);
  expect(back.games).toBeGreaterThan(games);
  expect(back.spin?.stopped).toHaveLength(1);
});

test("「終了」は合計のあとのレバーで払い出しへ移り、「復活」は上乗せが続く", async ({
  page,
}) => {
  await page.goto("/");
  const stage = page.locator(skyView);
  for (const luck of ["end", "back"]) {
    await openDebug(page, "bonus");
    await choose(page, "skyLuck", luck);
    await page.click("#skyStart");
    await stageReady(page);
    await page.click("#lowerPanel");
    await expect(page.locator(".spinning")).toHaveCount(3);
    for (const key of "123") await page.keyboard.press(key);
    // Nothing tells one from the other before the lever.
    await expect(stage).toHaveAttribute("data-state", "total", {
      timeout: 15_000,
    });
    await page.click("#lowerPanel");
    await expect(page.locator(".spinning")).toHaveCount(3);
    const { amount, left } = await savedGame(page);
    if (luck === "back") {
      expect(amount).toMatchObject({ left: 2 });
      await expect(stage).toHaveAttribute("data-state", "play");
      await expect(page.locator("#bonusStart")).toHaveCount(0);
    } else {
      expect(amount).toBeNull();
      expect(left).toBeGreaterThanOrEqual(300);
      await expect(page.locator("#bonusStart")).toBeVisible();
      await expect(stage).toBeHidden();
    }
  }
});

test("DUAL DRIVE の「終了」は払い出しへ移り、「復活」は同じ場面から3ゲーム続く", async ({
  page,
}) => {
  test.slow();
  await page.goto("/");
  const flight = page.locator(flightView);
  for (const luck of ["end", "back"]) {
    await openDebug(page, "bonus");
    await choose(page, "climbLuck", luck);
    await page.click("#climbStart");
    await expect(page.locator("#judgeView")).toHaveAttribute(
      "data-step",
      "ready",
    );
    await page.click("#lowerPanel");
    await expect(page.locator("#driveEntry")).toHaveCount(1);
    await expect(page.locator("#driveEntry")).toHaveCount(0, { timeout: 8000 });
    await stageReady(page);
    await page.click("#lowerPanel");
    await expect(page.locator(".spinning")).toHaveCount(3);
    for (const key of "123") await page.keyboard.press(key);
    // Nothing tells one from the other before the lever.
    await expect(flight).toHaveAttribute("data-state", "total", {
      timeout: 15_000,
    });
    const { legend } = await savedGame(page);
    await page.click("#lowerPanel");
    await expect(page.locator(".spinning")).toHaveCount(3);
    const { left, mode } = await savedGame(page);
    if (luck === "back") {
      expect([mode, left]).toEqual(["legend", 3]);
      expect((await savedGame(page)).legend!.climb!.stage).toBe(
        legend!.climb!.stage,
      );
      await expect(flight).toHaveAttribute("data-state", "play");
    } else {
      expect([mode, left]).toEqual(["bonus", legend!.total]);
      await expect(page.locator("#stage")).toHaveText("DUAL BONUS");
      await expect(flight).toBeHidden();
    }
  }
});
