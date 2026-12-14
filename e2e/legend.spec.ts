import { acceptAward, previewFilm } from "./award-controls.ts";
import { forceNext } from "./debug.ts";
import { listenForAudio } from "./observe.ts";
import type { Page, TestInfo } from "@playwright/test";
import { test, expect } from "./fixtures.ts";
const shot = (page: Page, info: TestInfo, name: string) =>
  page.screenshot({
    path: "test-results/" + info.project.name + "/" + name + ".png",
  });
// The lower panel follows the same stop order as Space. Check each accepted
// stop separately, including the remaining nav after a mid-game reload.
async function stopNext(page: Page, step: number, guided: boolean) {
  if (guided)
    await expect(page.locator("#bonusOrder > span.next")).toHaveText(
      String(step),
    );
  await page.locator("#lowerPanel").click();
  await expect(page.locator(".spinning")).toHaveCount(3 - step);
}
async function stopAll(page: Page, guided: boolean) {
  await expect(page.locator(".spinning")).toHaveCount(3);
  for (const step of [1, 2, 3]) await stopNext(page, step, guided);
}
const spin = async (page: Page, role: string) => {
  await forceNext(page, role);
  await page.locator("#lowerPanel").click();
  await stopAll(page, role === "bell");
};
test("DUAL DRIVEで途中復旧し、7個のランプから専用ボーナスへ", async ({
  page,
}, info) => {
  // Keep all 12 games and both reloads in the same playthrough.
  test.slow();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");

  await page.click("#menu");
  await page.selectOption("#moviesMode", "off");
  await page.click("#ok");
  await spin(page, "legend");
  await spin(page, "strong");
  // The confirmation spin pays its role but does not charge or extend a lamp.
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
  await expect(page.locator("#drive")).toBeHidden();
  await expect(page.locator("#driveStage, #driveScore")).toHaveCount(0);
  await forceNext(page, "strong");
  await page.click("#lowerPanel");
  await expect(page.locator("#stage")).toHaveText("DUAL DRIVE");
  await expect(page.locator("#count")).toHaveText("残り 7 G");
  await expect(page.locator("#drive")).toBeVisible();
  await stopAll(page, false);
  await expect(page.locator("#count")).toHaveText("残り 7 G");
  await expect(card).toBeHidden();
  await expect(page.locator("#segments i.clear")).toHaveCount(0);
  await expect(page.locator("#event")).toHaveText(/延長！\s*＋[0-9]+枚！/);
  await spin(page, "strong");
  await expect(page.locator("#awardArt")).toBeHidden();
  await expect(page.locator("#count")).toHaveText("残り 7 G");
  await expect(page.locator("#event")).toHaveText(/延長！\s*＋[0-9]+枚！/);
  await expect(page.locator("#event")).not.toContainText(/[0-9]+\s*G/);
  await expect(
    page.locator("#driveScore[data-extended] .drive-tag"),
  ).toHaveText("延長！");
  await shot(page, info, "dual");
  await forceNext(page, "bell");
  await page.click("#lowerPanel");
  await stopNext(page, 1, true);
  const order = page.locator("#bonusOrder");
  const remaining = await order.getAttribute("aria-label");
  expect(remaining).toMatch(/^停止順 [左中右]、[左中右]$/);
  await shot(page, info, "dualnav");
  await page.reload();
  await expect(page.locator(".spinning")).toHaveCount(2);
  await expect(order).toHaveAccessibleName(remaining!);
  await stopNext(page, 2, true);
  await stopNext(page, 3, true);
  await expect(page.locator("#segments i.clear")).toHaveCount(1);
  await expect(page.locator("#pay")).toHaveText("15");
  // 0.25–0.875 are natural DUAL bell draws with different stop orders.
  // Avoid reopening the debug drawer six times. The next reload resets RNG.
  for (let lamp = 2; lamp <= 7; lamp++) {
    await page.evaluate((roll) => {
      Math.random = () => roll;
    }, lamp / 8);
    await page.locator("#lowerPanel").click();
    await stopAll(page, true);
    await expect(page.locator("#segments i.clear")).toHaveCount(lamp);
  }
  await expect(page.locator("#stage")).toHaveText("DUAL DRIVE");
  const state = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("melslot.v1")!).s);
  const saved = await state();
  // Trigger and notice add nothing. Two strong hits (at least 300 each),
  // the restored bell (at least 50), then six controlled bells totalling 650.
  expect(saved.games).toBe(11);
  expect(saved.legend.gains).toBe(9);
  expect(saved.left).toBeGreaterThanOrEqual(1300);
  await expect(
    page.locator("#driveScore[data-phase=finish] .drive-figure"),
  ).toHaveText(saved.left.toLocaleString("ja-JP"));
  await shot(page, info, "dualend");
  await page.reload();
  await expect(page.locator("#stage")).toHaveText("DUAL DRIVE");
  await forceNext(page, "bell");
  await page.click("#lowerPanel");
  await expect(page.locator("#stage")).toHaveText("DUAL BONUS");
  await stopAll(page, true);
  expect((await state()).left).toBe(saved.left - 15);
  await page.click("#menu");
  await page.click("#story");
  await expect(page.locator(".chapter:enabled")).toHaveCount(8);
  await page.locator(".chapter").nth(7).click();
  await expect(page.locator("#panel")).toContainText("ふたりのシグナル");
  await page.click("#playChapter");
  await expect(page.locator("#panel")).toContainText("ふたりのシグナル");
  expect(errors).toEqual([]);
});
test("10秒のライブ映像と掛け合いが最後まで再生されてから操作を再開", async ({
  page,
}, info) => {
  await page.addInitScript(listenForAudio);
  await page.goto("/");

  await spin(page, "legend");
  await acceptAward(page);
  await page.locator(".stops button").first().click();
  await expect(page.locator(".spinning")).toHaveCount(2);
  await previewFilm(page, "legend");
  const film = page.locator(".lcd > video");
  await expect(film).toBeVisible();
  await page.waitForFunction(
    () =>
      document.querySelector<HTMLVideoElement>(".lcd > video")!.currentTime >
      8.7,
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
  expect(lines.map(([text]) => text)).toEqual([
    "ドラムから、合図を送るよっ！",
    "その音、受け取った！",
    "デュアル、ドライブ！",
  ]);
  expect(lines[1][1]).toBeCloseTo(2.19, 0);
  expect(lines[2][1]).toBeCloseTo(8.41, 0);
  await page.click("#menu");
  await page.click("#story");
  await page.click("#theater");
  await page.click('[data-clip="legend"]');
  await expect(page.locator("#screening")).toBeVisible();
  await page.click("#back");
  await page.keyboard.press("Escape");
  await expect(page.locator("#games")).toHaveText("1");
});
