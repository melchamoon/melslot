import { test, expect } from "./fixtures.ts";
test("設定変更・復元後に差枚グラフと設定別の実測値を確認", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.click("#fast");
  for (const [setting, role] of [
    [1, "replay"],
    [3, "common"],
    [3, "miss"],
  ] as const) {
    await page.click("#menu");
    await page.selectOption("#setting", String(setting));
    await page.selectOption("#force", role);
    await page.click("#ok");
    for (let i = 0; i < 4; i++) await page.keyboard.press("Space");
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
  for (const n of [0, 1, 6]) {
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
