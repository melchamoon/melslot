import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures.ts";
const read = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("melslot.v1")!).s);
test("最後の3枚を投入後リロードし、下に引くレバーで1回転", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await page.click("#menu");
  await page.check("#manualBet");
  await page.selectOption("#force", "miss");
  await page.click("#ok");
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem("melslot.v1")!);
    data.s.coins = 3;
    localStorage.setItem("melslot.v1", JSON.stringify(data));
  });
  await page.reload();
  const button = page.locator("#start");
  await expect(button).toHaveText("MAX BET");
  await button.click();
  await page.reload();
  await expect(button).toHaveText("LEVER");
  await expect(page.locator("#coins")).toHaveText("0");
  await page.screenshot({
    path: "test-results/" + testInfo.project.name + "/lever.png",
  });
  const pos = await button.boundingBox();
  if (!pos) throw Error("missing button");
  const { x, y, width, height } = pos;
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + width / 2, y + height / 2 + 44, { steps: 6 });
  await page.mouse.up();
  await expect(button).toHaveText("STOP");
  await expect(page.locator(".stops button:enabled")).toHaveCount(3);
  for (let i = 0; i < 3; i++) await page.keyboard.press("Space");
  await expect(page.locator("#borrow")).toBeVisible();
  const s = await read(page);
  expect(s.totalIn).toBe(3);
  expect(s.games).toBe(1);
  expect(s.coins).toBe(0);
});
test("ウェイト中に次の1回を予約、取消、再予約しても4.1秒間隔を維持", async ({
  page,
}) => {
  await page.goto("/");
  await page.click("#menu");
  await page.selectOption("#force", "miss");
  await page.click("#ok");
  const button = page.locator("#start");
  for (let i = 0; i < 4; i++) await page.keyboard.press("Space");
  const first = await read(page);
  await expect(button).toHaveText(/^WAIT/);
  await button.click();
  await expect(button).toHaveText(/^予約/);
  await button.click();
  await expect(button).toHaveText(/^WAIT/);
  await button.click();
  await expect(button).toHaveText("STOP", { timeout: 6500 });
  const second = await read(page);
  expect(second.started - first.started).toBeGreaterThanOrEqual(4100);
  expect(second.coins).toBe(494);
  expect(second.games).toBe(1);
});
test("オートをATで解除し、中央STOPは15枚ナビにも従う", async ({ page }) => {
  await page.goto("/");
  await page.click("#fast");
  await page.click("#menu");
  await page.selectOption("#autoPause", "at");
  await page.selectOption("#moviesMode", "off");
  await page.selectOption("#force", "at");
  await page.click("#ok");
  await page.click("#auto");
  await expect(page.locator("#at")).toHaveText("1");
  await expect(page.locator("#auto")).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator(".lcd>video")).toBeHidden();
  await page.click("#menu");
  await page.selectOption("#force", "bell");
  await page.click("#ok");
  const button = page.locator("#start");
  await button.click();
  const order = (await read(page)).spin.nav;
  for (let i = 0; i < 3; i++) {
    await button.click();
    if (i < 2)
      expect((await read(page)).spin.stopped).toEqual(order.slice(0, i + 1));
  }
  await expect(page.locator("#pay")).toHaveText("15");
  await page.reload();
  await page.click("#menu");
  await expect(page.locator("#moviesMode")).toHaveValue("off");
  await expect(page.locator("#autoPause")).toHaveValue("at");
});
