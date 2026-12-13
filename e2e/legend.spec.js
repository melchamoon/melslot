import { test, expect } from "@playwright/test";
const shot = (page, info, name) =>
  page.screenshot({
    path: "test-results/" + info.project.name + "/" + name + ".png",
  });
const spin = async (page, role) => {
  await page.click("#menu");
  await page.selectOption("#force", role);
  await page.click("#ok");
  for (let i = 0; i < 4; i++) await page.keyboard.press("Space");
};
test("DUAL DRIVEで途中復旧し、7個のランプから専用ボーナスへ", async ({
  page,
}, info) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.click("#fast");
  await page.click("#menu");
  await page.selectOption("#moviesMode", "off");
  await page.click("#ok");
  await spin(page, "legend");
  await expect(page.locator("#stage")).toHaveText("DUAL DRIVE");
  await expect(page.locator("#count")).toHaveText("残り 7 G");
  await expect(page.locator("#drive")).toBeVisible();
  await spin(page, "strong");
  await expect(page.locator("#count")).toHaveText("残り 7 G");
  await expect(page.locator("#event")).toContainText("＋1G");
  await page.waitForTimeout(425);
  await shot(page, info, "dual");
  await page.click("#menu");
  await page.selectOption("#force", "bell");
  await page.click("#ok");
  await page.click("#start");
  await page.keyboard.press("Space");
  await shot(page, info, "dualnav");
  await page.reload();
  await page.keyboard.press("Space");
  await page.keyboard.press("Space");
  await expect(page.locator("#segments i.clear")).toHaveCount(1);
  await expect(page.locator("#pay")).toHaveText("15");
  for (let i = 0; i < 6; i++) await spin(page, "bell");
  await expect(page.locator("#segments i.clear")).toHaveCount(7);
  await expect(page.locator("#stage")).toHaveText("DUAL BONUS");
  await page.waitForTimeout(420);
  await shot(page, info, "dualend");
  const state = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("melslot.v1")).s);
  const saved = await state();
  expect(saved.left).toBeGreaterThanOrEqual(650);
  await page.reload();
  await spin(page, "bell");
  expect((await state()).left).toBe(saved.left - 15);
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
  await page.addInitScript(() => {
    window.lines = [];
    const { start } = AudioBufferSourceNode.prototype;
    AudioBufferSourceNode.prototype.start = function (...params) {
      if (this.buffer?.duration > 60 && params[2]) {
        window.lines.push([
          params[1],
          document.querySelector("video").currentTime,
        ]);
      }
      return start.apply(this, params);
    };
  });
  await page.goto("/");
  await page.click("#fast");
  await spin(page, "legend");
  const film = page.locator(".lcd video");
  await expect(film).toBeVisible();
  await page.waitForFunction(
    () => document.querySelector(".lcd video").currentTime > 8.7,
    null,
    { timeout: 14000 },
  );
  await shot(page, info, "dualmovie");
  await expect(film).toBeHidden();
  await expect(page.locator("#start")).toHaveText("START");
  expect(await film.evaluate((el) => el.ended)).toBe(true);
  const lines = await page.evaluate(() =>
    window.lines.filter(([offset]) => offset >= 133),
  );
  expect(lines.map(([offset]) => Math.round(offset))).toEqual([134, 136, 138]);
  expect(lines[1][1]).toBeCloseTo(2.19, 0);
  expect(lines[2][1]).toBeCloseTo(8.41, 0);
  await page.click("#story");
  await page.click("#theater");
  await page.click('[data-clip="legend"]');
  await expect(page.locator("#screening")).toBeVisible();
  await page.click("#back");
  await page.keyboard.press("Escape");
  await expect(page.locator("#games")).toHaveText("1");
});
