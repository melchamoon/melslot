import { acceptAward, previewFilm } from "./award-controls.ts";
import { forceNext, openDebug } from "./debug.ts";
import { listenForAudio } from "./observe.ts";
import type { Page, TestInfo } from "@playwright/test";
import { test, expect } from "./fixtures.ts";
const shot = (page: Page, info: TestInfo, name: string) =>
  page.screenshot({
    path: "test-results/" + info.project.name + "/" + name + ".png",
  });
async function stopNext(page: Page, step: number) {
  await page.locator("#lowerPanel").click();
  await expect(page.locator(".spinning")).toHaveCount(3 - step);
}
async function stopAll(page: Page) {
  await expect(page.locator(".spinning")).toHaveCount(3);
  for (const step of [1, 2, 3]) await stopNext(page, step);
}
const spin = async (page: Page, role: string) => {
  await forceNext(page, role);
  await page.locator("#lowerPanel").click();
  await stopAll(page);
};
test("DUAL DRIVEで途中復旧し、最終ゲームのリザルトから専用ボーナスへ", async ({
  page,
}, info) => {
  // Keep the full playthrough and both reloads in the same playthrough.
  test.slow();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");

  await page.click("#menu");
  await page.click("#ok");
  await openDebug(page, "draw");
  await page.click("#drawScenes summary");
  await page.selectOption("#sceneChoice", "drive");
  await page.click("#reserveScene");
  await page.click("#lowerPanel");
  await stopAll(page);
  await spin(page, "strong");
  // The confirmation spin pays its role but does not add to the total.
  const card = page.locator("#awardArt[data-confirmed][data-kind=legend]");
  await expect(card).toBeVisible();
  await expect(card.locator(":scope > div")).toHaveText("ボーナス確定");
  await expect(card.locator(":scope > img")).toHaveAttribute(
    "src",
    /bonus-celebrate[.]jpg$/,
  );
  await expect(card).toHaveAttribute("data-tone", "gold");
  await expect(page.locator("#stage")).toHaveText("ボーナス");
  await expect(page.locator("#count")).toBeEmpty();
  await expect(card.locator(":scope > div > b")).toBeHidden();
  await expect(page.locator("#event")).toBeEmpty();
  await expect(page.locator("#driveTotal")).toBeHidden();
  await expect(page.locator("#driveStage, #driveScore")).toHaveCount(0);
  await spin(page, "miss");
  await expect(page.locator("#judgeView")).toHaveAttribute(
    "data-step",
    "ready",
  );
  await page.click("#lowerPanel");
  await expect(page.locator("#driveEntry")).toBeVisible();
  await expect(page.locator("#driveEntry")).toHaveCount(0, { timeout: 8000 });
  await expect(page.locator(".spinning")).toHaveCount(0);
  await forceNext(page, "strong");
  await page.click("#lowerPanel");
  await expect(page.locator("#stage")).toHaveText("DUAL DRIVE");
  await expect(page.locator("#count")).toBeHidden();
  await expect(page.locator("#driveEntry")).toHaveCount(0, { timeout: 8000 });
  await expect(page.locator("#driveTotal")).toBeVisible();
  const remaining = page.locator(".lcd > .award-games");
  await expect(remaining).toHaveText("LAST 6G");
  await stopAll(page);
  await expect(remaining).toHaveText("LAST 6G");
  await expect(page.locator("#count")).toBeHidden();
  await expect(card).toBeHidden();
  await expect(page.locator("#segments")).toHaveCount(0);
  await expect(page.locator("#event")).toHaveText(/^＋[0-9]+枚！/);
  await spin(page, "strong");
  await expect(remaining).toHaveText("LAST 5G");
  await expect(page.locator("#awardArt")).toBeHidden();
  await expect(page.locator("#count")).toBeHidden();
  await expect(page.locator("#event")).toHaveText(/^＋[0-9]+枚！/);
  await expect(page.locator("#event")).not.toContainText(/[0-9]+\s*G/);
  await expect(page.locator("#driveScore")).toHaveText(/^＋[0-9]+$/);
  await shot(page, info, "dual");
  await page.evaluate(() => {
    Math.random = () => 0.92;
  });
  await forceNext(page, "bell");
  await page.click("#lowerPanel");
  const order = page.locator("#bonusOrder");
  await stopNext(page, 1);
  await expect(remaining).toHaveText("LAST 4G");
  await expect(order).toBeHidden();
  await shot(page, info, "dualspin");
  await page.reload();
  await expect(page.locator(".spinning")).toHaveCount(2);
  await expect(remaining).toHaveText("LAST 4G");
  await expect(page.locator("#count")).toBeHidden();
  await expect(order).toBeHidden();
  await expect(order).not.toHaveAttribute("aria-label");
  await stopNext(page, 2);
  await stopNext(page, 3);
  await expect(page.locator("#pay")).toHaveText("0");
  // 0.25–0.875 are natural DUAL bell draws with different stop orders.
  // Avoid reopening the debug drawer. The next reload resets RNG.
  for (let game = 2; game <= 5; game++) {
    await page.evaluate((roll) => {
      Math.random = () => roll;
    }, game / 8);
    await page.locator("#lowerPanel").click();
    await expect(remaining).toHaveText(`LAST ${5 - game}G`);
    await stopAll(page);
    await expect(remaining).toHaveText(`LAST ${5 - game}G`);
  }
  await expect(page.locator("#stage")).toHaveText("DUAL DRIVE");
  const state = () =>
    page.evaluate(() => JSON.parse(window.testSave.getItem("melslot.v3")!).s);
  const saved = await state();
  // Trigger, notice and LIVE JUDGE add nothing. Two strong hits (at least 300 each),
  // the restored bell (at least 50), then four more games.
  expect(saved.games).toBe(10);
  expect(saved.legend.gains).toBe(7);
  expect(saved.left).toBeGreaterThanOrEqual(850);
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "bet",
  );
  await page.click("#lowerPanel");
  await expect(remaining).toBeHidden();
  await expect(page.locator("#driveScore[data-phase=finish]")).toHaveText(
    String(saved.left),
  );
  await shot(page, info, "dualend");
  await page.reload();
  await expect(page.locator("#driveScore[data-phase=finish]")).toBeVisible();
  await expect(page.locator("#stage")).toBeHidden();
  await expect(page.locator("#count")).toBeHidden();
  await forceNext(page, "bell");
  await page.click("#lowerPanel");
  await expect(page.locator("#stage")).toHaveText("DUAL BONUS");
  await expect(page.locator("#count")).toBeVisible();
  await expect(page.locator("#count")).toHaveText(`LAST ${saved.left}`);
  await expect(order).toBeVisible();
  await stopAll(page);
  expect((await state()).left).toBe(saved.left - 15);
  expect(errors).toEqual([]);
});
test("ライブ開幕映像と字幕が最後まで再生されてから操作を再開", async ({
  page,
}, info) => {
  await listenForAudio(page);
  await page.goto("/");

  await spin(page, "legend");
  await acceptAward(page);
  await page.locator(".stops button").first().click();
  await expect(page.locator(".spinning")).toHaveCount(2);
  await previewFilm(page, "live");
  const film = page.locator(".lcd > video");
  await expect(film).toBeVisible();
  await page.waitForFunction(
    () =>
      document.querySelector<HTMLVideoElement>(".lcd > video")!.currentTime >
      1.1,
    null,
    { timeout: 14000 },
  );
  await shot(page, info, "dualmovie");
  await expect(film).toBeHidden();
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "stop",
  );
  expect(await film.evaluate((el: HTMLVideoElement) => el.ended)).toBe(true);
  const lines = await page.evaluate(() => window.lines);
  expect(lines.map(([text]) => text)).toEqual(["届け、二人の音！"]);
  await expect(page.locator("#games")).toHaveText("1");
});
