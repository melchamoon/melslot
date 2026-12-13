import { forceNext } from "./debug.ts";
import { test, expect, createSave } from "./fixtures.ts";
import type { GameState } from "../src/engine/types.ts";

test.use({ hasTouch: true });
test("下パネル全体が1タップ1操作になり、途中でリールやボタンを直接押せる", async ({
  page,
}) => {
  await page.goto("/");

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

  const tap = () => page.tap("#lowerPanel");
  const read = () =>
    page.evaluate(
      (): GameState => JSON.parse(localStorage.getItem("melslot.v1")!).s,
    );
  await forceNext(page, "bonus");
  await tap();
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "lever",
  );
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

test("メダル帯はリール・3灯の下、ボタンの上。大きな枚数と払出15枚が重ならない", async ({
  page,
}, info) => {
  await page.goto("/");
  await createSave(page);
  await expect(page.locator("#pay")).toHaveText("0");
  await forceNext(page, "bell");
  await page.tap("#lowerPanel");
  for (const i of [1, 2, 0]) await page.locator(".stops button").nth(i).tap();
  await expect(page.locator("#coins")).toHaveText("512");
  await expect(page.locator("#pay")).toHaveText("15");
  await page.evaluate(() => {
    const save = JSON.parse(localStorage.getItem("melslot.v1")!);
    save.s.coins = Number.MAX_SAFE_INTEGER;
    localStorage.setItem("melslot.v1", JSON.stringify(save));
  });
  await page.reload();
  await expect(page.locator("#pay")).toHaveText("15");
  await expect(page.locator("#coins")).toHaveText("9,007,199,254,740,991");
  await expect(page.locator(".diamonds i")).toHaveCount(3);
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    const positions = await page.evaluate(() => {
      const box = (q: string) =>
        document.querySelector(q)!.getBoundingClientRect();
      const arm = box(".meter");
      const left = box(".meter div:first-child");
      const right = box(".meter div:last-child");
      return {
        above:
          box("#reels").bottom < box(".diamonds").bottom &&
          box(".diamonds").bottom <= arm.top + 1,
        inside:
          left.left >= arm.left - 1 &&
          left.right < right.left &&
          right.right <= arm.right + 1,
        below: arm.bottom <= box(".console").top + 1,
        height: box(".stops button").height,
      };
    });
    expect(positions).toMatchObject({ above: true, inside: true, below: true });
    expect(positions.height).toBeGreaterThanOrEqual(44);
    await page.screenshot({
      animations: "disabled",
      path: "test-results/" + info.project.name + "/coins-" + width + ".png",
    });
  }
});
