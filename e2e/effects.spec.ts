import { forceNext } from "./debug.ts";
import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures.ts";
async function play(page: Page, flag: string) {
  await forceNext(page, flag);
  await page.click("#lowerPanel");
}
async function finish(page: Page) {
  for (const n of "321") await page.keyboard.press(n);
}
async function shot(page: Page, project: { name: string }, name: string) {
  await page.screenshot({
    path: "test-results/" + project.name + "/" + name + ".png",
  });
}
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0.984;
  });
  await page.goto("/");
});
test("次回レバー予告の途中で再入力しても抽選は一度だけ。停止は通常回転から", async ({
  page,
}) => {
  await play(page, "reverse");
  await finish(page);
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
  await expect(page.locator("#pay")).toHaveText("1");
  await expect(page.locator("#coins")).toHaveText("498");
  await expect(page.locator("#suspense")).toBeVisible();
  await page.keyboard.press("Space");
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "wait",
  );
  await expect(page.locator("#reels")).toHaveAttribute("aria-busy", "true");
  await page.keyboard.press("Space");
  await expect(page.locator(".light-guide")).toBeVisible();
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await page.reload();
  await expect(page.locator("#games")).toHaveText("1");
  await expect(page.locator("#coins")).toHaveText("495");
  await finish(page);
  await expect(page.locator("#count")).toHaveText("残り 7 G");
});
test("特訓場で右下がりベルの払出と停止位置を復元", async ({ page }, info) => {
  await play(page, "boost");
  await finish(page);
  await expect(page.locator("#boost")).toHaveCount(0);
  await play(page, "miss");
  await finish(page);
  await play(page, "common");
  await expect(page.locator("main")).toHaveAttribute(
    "data-location",
    "training-room",
  );
  await finish(page);
  await page.reload();
  await expect(page.locator("#stage")).toHaveText("秘密の特訓場");
  await expect(page.locator(".hit-lit")).toHaveCount(3);
  const payout = page.locator("#pay");
  await expect(payout).toHaveText("15");
  const insets = await payout.evaluate(async (element) => {
    await document.fonts.ready;
    const frame = element.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(element);
    const text = range.getBoundingClientRect();
    return [text.left - frame.left, frame.right - text.right];
  });
  expect(Math.min(...insets)).toBeGreaterThan(0);
  for (let i = 0; i < 3; i++)
    await expect(
      page.locator(".reel").nth(i).locator("img").nth(i),
    ).toHaveAttribute("src", /bell\.png$/);
  await expect(page.locator(".hit-lit img")).toHaveCount(3);
  await expect(page.locator("#event")).not.toContainText("ベル");
  await shot(page, info.project, "slope");
  await page.click("#lowerPanel");
  await expect(page.locator(".hit-lit")).toHaveCount(0);
});
