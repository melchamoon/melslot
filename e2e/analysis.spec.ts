import { forceNext } from "./debug.ts";
import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures.ts";

// Play one game a key at a time. A press during a lever effect is ignored,
// so wait for each key to be accepted before the next one or a reload.
async function playGame(page: Page) {
  const panel = page.locator("#lowerPanel");
  const spinning = page.locator(".spinning");
  await expect(panel).toHaveAttribute("data-action", /^(start|replay)$/);
  await page.keyboard.press("Space");
  for (let left = 3; left > 0; left--) {
    await expect(panel).toHaveAttribute("data-action", "stop");
    await expect(spinning).toHaveCount(left);
    await page.keyboard.press("Space");
  }
  await expect(spinning).toHaveCount(0);
  await expect(panel).not.toHaveAttribute("data-action", /^(stop|wait)$/);
}
test("設定変更・復元後に差枚グラフと合算した遊技実績を確認", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");

  for (const [setting, role] of [
    [1, "replay"],
    [3, "common"],
    [3, "miss"],
  ] as const) {
    await forceNext(page, role, setting);
    await playGame(page);
  }
  await page.reload();
  await page.click("#data");
  await expect(page.locator("#plotAmount")).toHaveText("+9 枚");
  await page.locator("#trend").press("Home");
  await expect(page.locator("#plotAmount")).toHaveText("0 枚");
  await page.locator("#trend").click({ position: { x: 238, y: 33 } });
  await expect(page.locator("#plotAmount")).toHaveText("+9 枚");
  await expect(page.locator("#panel")).not.toContainText("強制フラグ");
  await page.click("#openAnalysis");
  await expect(page.locator("#panelTitle")).toHaveText("遊技実績");
  await expect(page.locator("[data-setting]")).toHaveCount(0);
  const summary = page.locator(".highlights b");
  await expect(summary.nth(0)).toHaveText("3 G");
  await expect(summary.nth(2)).toHaveText("200.0%");
  await expect(page.locator("#analysis")).not.toContainText("強制フラグ");
  await expect(summary.nth(1)).toHaveText("+9 枚");
  await expect(
    page.locator("tr").filter({ hasText: "共通ベル" }),
  ).toContainText("1 / 3");
  await page.screenshot({
    path: "test-results/" + info.project.name + "/counts.png",
  });
  await page.setViewportSize({ width: 320, height: 568 });
  expect(
    await page.locator("dialog").evaluate((d) => d.scrollWidth - d.clientWidth),
  ).toBeLessThanOrEqual(1);
  await expect(page.locator("#analysis")).not.toContainText(
    /undefined|NaN|Infinity/,
  );
  const back = page.locator("#returnStats");
  const close = page.locator("#ok");
  const backBox = await back.boundingBox();
  const closeBox = await close.boundingBox();
  const body = page.locator(".page-body");
  expect(
    await body.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
      return el.scrollTop;
    }),
  ).toBeGreaterThan(0);
  expect(await back.boundingBox()).toEqual(backBox);
  expect(await close.boundingBox()).toEqual(closeBox);
  await expect(back).toBeInViewport({ ratio: 1 });
  await expect(close).toBeInViewport({ ratio: 1 });
  await page.click("#returnStats");
  await expect(page.locator("#plotAmount")).toHaveText("+9 枚");
  await expect(back).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("デバッグの設定0・7の実績も再読み込み後に合算", async ({ page }) => {
  await page.goto("/");
  for (const setting of [0, 7]) {
    await forceNext(page, "miss", setting);
    await playGame(page);
  }
  await page.reload();
  await page.click("#data");
  await page.click("#openAnalysis");
  const games = page.locator(".highlights b").first();
  await expect(games).toHaveText("2 G");
  await expect(page.locator(".highlights b").nth(1)).toHaveText("-6 枚");
});
