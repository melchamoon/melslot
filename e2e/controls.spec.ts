import { openDebug, forceNext, toggleAuto } from "./debug.ts";
import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures.ts";
const read = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("melslot.v2")!).s);
test("最後の3枚を投入後リロードし、下に引くレバーで1回転", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await page.click("#menu");
  await page.check("#manualBet");
  await page.click("#ok");
  await forceNext(page, "miss");
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem("melslot.v2")!);
    data.s.coins = 3;
    localStorage.setItem("melslot.v2", JSON.stringify(data));
  });
  await page.reload();
  const button = page.locator("#lowerPanel");
  await expect(button).toHaveAttribute("data-action", "bet");
  await button.click();
  await page.reload();
  await expect(button).toHaveAttribute("data-action", "lever");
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
  await expect(button).toHaveAttribute("data-action", "stop");
  await expect(page.locator(".stops button:enabled")).toHaveCount(3);
  for (let i = 0; i < 3; i++) await page.keyboard.press("Space");
  await expect(page.locator("#borrow")).toBeVisible();
  const s = await read(page);
  expect(s.totalIn).toBe(3);
  expect(s.games).toBe(1);
  expect(s.coins).toBe(0);
});
test("第3停止の直後に次の1Gを開始し、待機や予約を保存しない", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Date.now = () => 1700000000000;
    Math.random = () => 0.99;
  });
  await page.goto("/");
  await expect(page.locator("#start, #fast, main #payoutTable")).toHaveCount(0);
  await forceNext(page, "miss");
  for (let i = 0; i < 4; i++) await page.keyboard.press("Space");
  const panel = page.locator("#lowerPanel");
  await expect(panel).toHaveAttribute("data-action", "start");
  await panel.click();
  await expect(panel).toHaveAttribute("data-action", "stop");
  const second = await read(page);
  expect(second.coins).toBe(494);
  expect(second.games).toBe(1);
  expect(second.spin.stopped).toEqual([]);
  expect(second).not.toHaveProperty("started");
  await page.reload();
  await expect(page.locator(".spinning")).toHaveCount(3);
  for (const key of "123") await page.keyboard.press(key);
  await expect(panel).toHaveAttribute("data-action", "start");
  await page.keyboard.press("Space");
  expect((await read(page)).games).toBe(2);
  await expect(page.locator(".spinning")).toHaveCount(3);
});
test("配当表は設定から開ける。開閉でメダルや回転数を変えない", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("#payoutTable")).toHaveCount(0);
  await page.click("#menu");
  const guide = page.locator("#howto");
  await guide.locator("summary").click();
  await expect(guide).toContainText("LIVE JUDGE");
  await expect(guide).toContainText("3つのリール");
  await expect(guide).toContainText("赤7ダブルは200枚固定");
  await expect(guide).toContainText("50〜300枚");
  await expect(guide).not.toContainText(/STチャンス|期待度は弱|7音で/);
  await page.click("#panel #payoutTable");
  await expect(page.locator(".payout")).toHaveCount(12);
  for (const [label, amount] of [
    ["赤7シングル", "100枚"],
    ["赤7ダブル", "200枚"],
    ["青7", "300枚＋"],
    ["上位の青7", "300枚＋"],
  ]) {
    const card = page
      .locator(".payout")
      .filter({ has: page.getByText(label, { exact: true }) });
    await expect(card).toContainText(amount);
    await card.click();
    await expect(page.locator("#payoutExample")).toContainText(
      "目標 " + amount,
    );
  }
  const notes = page.locator("#payoutBook");
  await expect(notes).toContainText("6Gの上乗せを保証");
  await expect(notes).toContainText(
    "目押しや押し順を外すと、そのゲームの払い出しは0枚",
  );
  await expect(notes).toContainText(
    "セッションや上乗せの抽選結果は変わりません",
  );
  await expect(notes).toContainText("7の枚数はボーナスの払い出し目標");
  await expect(
    page.locator(".payout").filter({ hasText: "リプレイ" }),
  ).toContainText("再遊技");
  await page.click("#backToMenu");
  await page.click("#ok");
  await expect(page.locator("#coins")).toHaveText("500");
  await expect(page.locator("#games")).toHaveText("0");
});
test("オートをATで解除し、下パネルの停止も15枚ナビに従う", async ({ page }) => {
  await page.goto("/");

  await page.click("#menu");
  await page.selectOption("#moviesMode", "off");
  await page.click("#ok");
  await forceNext(page, "at");
  await openDebug(page, "run");
  await page.selectOption("#autoPause", "at");
  await toggleAuto(page);
  await expect(page.locator("#at")).toHaveText("1");
  await expect(page.locator("#auto")).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator(".lcd>video")).toBeHidden();
  // The automatic stop is now the lever that discloses the AT result.
  const button = page.locator("#lowerPanel");
  await expect(page.locator(".spinning")).toHaveCount(3);
  for (let i = 0; i < 3; i++) await button.click();
  await forceNext(page, "bell");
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
