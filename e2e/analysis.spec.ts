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
test("設定変更・復元後に差枚グラフと設定別の実測値を確認", async ({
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
  await page.click("#openAnalysis");
  const summary = page.locator(".highlights b");
  await expect(summary.nth(0)).toHaveText("3 G");
  await expect(summary.nth(2)).toHaveText("200.0%");
  await expect(page.locator("#analysis")).toContainText("強制フラグ使用 3 G");
  await page.click('[data-setting="1"]');
  await expect(summary.nth(1)).toHaveText("-3 枚");
  await page.click('[data-setting="3"]');
  await expect(summary.nth(1)).toHaveText("+12 枚");
  await expect(
    page.locator("tr").filter({ hasText: "共通ベル" }),
  ).toContainText("1 / 2");
  await page.screenshot({
    path: "test-results/" + info.project.name + "/counts.png",
  });
  await page.setViewportSize({ width: 320, height: 568 });
  for (const n of ["all", 0, 1, 6, 7]) {
    await page.click('[data-setting="' + n + '"]');
    expect(
      await page
        .locator("dialog")
        .evaluate((d) => d.scrollWidth - d.clientWidth),
    ).toBeLessThanOrEqual(1);
    await expect(page.locator("#analysis")).not.toContainText(
      /undefined|NaN|Infinity/,
    );
  }
  await page.click("#returnStats");
  await expect(page.locator("#plotAmount")).toHaveText("+9 枚");
  expect(errors).toEqual([]);
});

test("デバッグの設定0・7を選択し、設定別実績を再読み込み後に確認", async ({
  page,
}) => {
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
  for (const setting of [0, 7]) {
    await page.click('[data-setting="' + setting + '"]');
    await expect(games).toHaveText("1 G");
  }
});
