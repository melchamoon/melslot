import { acceptAward, previewFilm } from "./award-controls.ts";
import { forceNext } from "./debug.ts";
import { listenForAudio } from "./observe.ts";
import type { Page, TestInfo } from "@playwright/test";
import { test, expect } from "./fixtures.ts";
const shot = (page: Page, info: TestInfo, name: string) =>
  page.screenshot({
    path: "test-results/" + info.project.name + "/" + name + ".png",
  });
const spin = async (page: Page, role: string) => {
  await forceNext(page, role);
  for (let i = 0; i < 4; i++) await page.keyboard.press("Space");
};
test("DUAL DRIVEで途中復旧し、7個のランプから専用ボーナスへ", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");

  await page.click("#menu");
  await page.selectOption("#moviesMode", "off");
  await page.click("#ok");
  await spin(page, "legend");
  await forceNext(page, "strong");
  await page.click("#lowerPanel");
  await expect(page.locator("#stage")).toHaveText("DUAL DRIVE");
  await expect(page.locator("#count")).toHaveText("残り 7 G");
  await expect(page.locator("#drive")).toBeVisible();
  for (const key of "123") await page.keyboard.press(key);
  await expect(page.locator("#count")).toHaveText("残り 7 G");
  // The opening award covers its entire spin, including the first extension.
  await expect(page.locator("#awardArt[data-confirmed]")).toBeVisible();
  await expect(page.locator("#event")).toBeEmpty();
  await spin(page, "strong");
  await expect(page.locator("#awardArt")).toBeHidden();
  await expect(page.locator("#count")).toHaveText("残り 7 G");
  await expect(page.locator("#event")).toHaveText(/延長！\s*＋[0-9]+枚！/);
  await expect(page.locator("#event")).not.toContainText(/[0-9]+\s*G/);
  await page.waitForTimeout(425);
  await shot(page, info, "dual");
  await forceNext(page, "bell");
  await page.click("#lowerPanel");
  await page.keyboard.press("Space");
  await shot(page, info, "dualnav");
  await page.reload();
  await page.keyboard.press("Space");
  await page.keyboard.press("Space");
  await expect(page.locator("#segments i.clear")).toHaveCount(1);
  await expect(page.locator("#pay")).toHaveText("15");
  for (let i = 0; i < 6; i++) await spin(page, "bell");
  await expect(page.locator("#segments i.clear")).toHaveCount(7);
  await expect(page.locator("#stage")).toHaveText("DUAL DRIVE");
  await page.waitForTimeout(420);
  await shot(page, info, "dualend");
  const state = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("melslot.v1")!).s);
  const saved = await state();
  // Two extended strong hits (300 each) and seven settled notes (50 each).
  expect(saved.left).toBeGreaterThanOrEqual(950);
  await page.reload();
  await expect(page.locator("#stage")).toHaveText("DUAL DRIVE");
  await forceNext(page, "bell");
  await page.click("#lowerPanel");
  await expect(page.locator("#stage")).toHaveText("DUAL BONUS");
  for (let i = 0; i < 3; i++) await page.keyboard.press("Space");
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
  await page.keyboard.press("1");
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
