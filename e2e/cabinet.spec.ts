import { forceNext } from "./debug.ts";
import { test, expect } from "./fixtures.ts";
import type { GameState } from "../src/engine/types.ts";

test.use({ hasTouch: true });
test("下パネル全体が1タップ1操作になり、途中でリールやボタンを直接押せる", async ({
  page,
}) => {
  await page.goto("/");
  await page.tap("#fast");
  await forceNext(page, "miss");
  const panel = page.locator("#lowerPanel");
  await panel.tap({ position: { x: 13, y: 14 } });
  await expect(page.locator("#coins")).toHaveText("497");
  await expect(page.locator(".spinning")).toHaveCount(3);
  await panel.tap();
  await expect(page.locator(".reel").first()).not.toHaveClass(/spinning/);
  await page.tap(".stops button:last-child");
  await expect(page.locator(".spinning")).toHaveCount(1);
  await page.reload();
  await expect(page.locator(".reel").nth(1)).toHaveClass(/spinning/);
  const rect = await panel.boundingBox();
  if (!rect) throw Error("missing faceplate");
  await panel.tap({ position: { x: rect.width - 16, y: rect.height - 14 } });
  await expect(page.locator("#games")).toHaveText("1");
  await page.tap("#lever");
  await expect(page.locator(".spinning")).toHaveCount(3);
  await page.tap(".reel:last-child");
  await expect(page.locator(".spinning")).toHaveCount(2);
});
test("パネルがMAX BETとレバー、ボーナスの順押し以外のナビにも対応", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Math.random = () => 0.91;
  });
  await page.goto("/");
  await page.tap("#menu");
  await page.check("#manualBet");
  await page.selectOption("#moviesMode", "off");
  await page.tap("#ok");
  await page.tap("#fast");
  const tap = () => page.tap("#lowerPanel");
  const read = () =>
    page.evaluate(
      (): GameState => JSON.parse(localStorage.getItem("melslot.v1")!).s,
    );
  await forceNext(page, "bonus");
  await tap();
  await expect(page.locator("#start")).toHaveText("LEVER");
  expect((await read()).coins).toBe(497);
  await tap();
  for (let i = 0; i < 3; i++) await tap();
  expect((await read()).mode).toBe("bonus");
  await forceNext(page, "bell");
  await tap();
  await page.tap("#lever");
  const order = (await read()).spin?.nav;
  if (!order) throw Error("ナビが表示されません");
  expect(order).not.toEqual([0, 1, 2]);
  for (const i of order) {
    await expect(page.locator(".stops button").nth(i)).toHaveClass(/next/);
    await tap();
  }
  await expect(page.locator("#pay")).toHaveText("15");
  expect((await read()).games).toBe(2);
});
test("金ネームへの道をメニュー内に置き、小さい画面でも筐体と閉じるボタンを切らない", async ({
  page,
}, info) => {
  await page.goto("/");
  for (const [width, height] of [
    [320, 568],
    [375, 667],
    [390, 844],
    [430, 932],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    const layout = await page.evaluate(() => {
      const box = (q: string) =>
        document.querySelector(q)!.getBoundingClientRect();
      const main = box("main");
      return {
        center: main.x + main.width / 2,
        bottom: main.bottom,
        height: document.documentElement.scrollHeight,
        width: document.documentElement.scrollWidth,
        button: box(".stops button").width,
        ratio: box("#reels").width / main.width,
      };
    });
    expect(layout.center).toBeCloseTo(width / 2, 0);
    expect(layout.width).toBe(width);
    expect(layout.height).toBeLessThanOrEqual(height + 1);
    expect(layout.bottom).toBeLessThanOrEqual(height + 1);
    expect(layout.button).toBeGreaterThanOrEqual(44);
    expect(layout.ratio).toBeGreaterThan(0.55);
    expect(layout.ratio).toBeLessThan(0.66);
    await expect(page.locator("main #story")).toHaveCount(0);
    if (width === 390 || width === 1440)
      await page.screenshot({
        path: "test-results/" + info.project.name + "/housing" + width + ".png",
      });
  }
  await page.setViewportSize({ width: 320, height: 568 });
  await page.tap("#menu");
  const entry = page.getByRole("button", { name: "金ネームへの道" });
  await expect(entry).toBeInViewport({ ratio: 1 });
  await page.screenshot({
    path: "test-results/" + info.project.name + "/gold-entry.png",
  });
  await entry.tap();
  await expect(page.locator("dialog h2")).toContainText("金ネームへの道");
  await page.tap("dialog .close-button");
  await expect(page.locator("#panel")).toBeHidden();
});
