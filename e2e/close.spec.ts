import type { Locator, Page } from "@playwright/test";
import { test, expect } from "./fixtures.ts";

async function pressClose(page: Page, close: Locator) {
  const icon = close.locator("svg");
  const button = await close.boundingBox();
  const cross = await icon.boundingBox();
  if (!button || !cross) throw Error("missing close icon");
  const x = button.x + button.width / 2,
    y = button.y + button.height / 2;
  expect(button.width).toBeCloseTo(button.height, 2);
  expect(cross.x + cross.width / 2).toBeCloseTo(x, 1);
  expect(cross.y + cross.height / 2).toBeCloseTo(y, 1);
  // Hold the pointer down so a temporary :active shift is observable.
  await page.mouse.move(x, y);
  await page.mouse.down();
  try {
    await expect(close).toHaveCSS("transform", "none");
    expect(await close.boundingBox()).toEqual(button);
    expect(await icon.boundingBox()).toEqual(cross);
  } finally {
    await page.mouse.up();
  }
  await expect(close).toBeHidden();
}

for (const width of [390, 1440]) {
  test(
    "設定の×を押す間もボタンとアイコンの中心を保つ " + width + "px",
    async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/");
      await page.locator(".reel").first().waitFor();
      const dialog = page.locator("#panel");
      const close = dialog.getByRole("button", { name: "閉じる", exact: true });
      const cabinet = page.locator("main");
      const original = await cabinet.boundingBox();
      for (const end of [false, true]) {
        await page.click("#menu");
        await expect(dialog.getByRole("heading", { level: 2 })).toHaveText(
          "遊び方・設定",
        );
        if (end)
          await dialog.evaluate((el) => {
            el.scrollTop = el.scrollHeight;
          });
        await pressClose(page, close);
        await expect(dialog).toBeHidden();
        expect(await cabinet.boundingBox()).toEqual(original);
      }
      if (width === 390) {
        await page.click("#debugToggle");
        await pressClose(page, page.locator("#debugClose"));
        expect(await cabinet.boundingBox()).toEqual(original);
      }
    },
  );
}

test.describe("タッチ操作", () => {
  test.use({ hasTouch: true });
  test("タッチで閉じた直後に背面の台を誤操作しない", async ({ page }) => {
    await page.goto("/");
    await page.tap("#menu");
    await page.tap("#panel .close-button");
    await expect(page.locator("#panel")).toBeHidden();
    await expect(page.locator("#lowerPanel")).toHaveAttribute(
      "data-action",
      "start",
    );
    await expect(page.locator("#coins")).toHaveText("500");
    await expect(page.locator("#games")).toHaveText("0");
  });
});

test("設定の見出しと×をスクロール中も揃え、ジャンプ先とクレジットを隠さない", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await page.click("#menu");
  const panel = page.locator("#panel");
  const title = panel.locator("h2");
  const close = panel.locator(".close-button");
  const bounds = await panel.boundingBox();
  const top = await title.boundingBox();
  const button = await close.boundingBox();
  if (!top || !button) throw Error("missing settings header");
  await expect(title).toHaveCSS("background-color", /^rgb\(/);
  expect(button.y).toBeGreaterThanOrEqual(top.y);
  expect(button.y + button.height).toBeLessThanOrEqual(top.y + top.height);
  for (const target of ["howto", "controlTitle", "volumeTitle", "credits"]) {
    if (target === "credits") {
      await page.click("#credits summary");
      await expect(page.locator("#credits summary")).toBeInViewport({
        ratio: 0.99,
      });
    } else await page.click('[data-jump="' + target + '"]');
    const chapter = await page.locator("#" + target).boundingBox();
    expect(chapter?.y).toBeGreaterThanOrEqual(top.y + top.height - 1);
    expect(await panel.boundingBox()).toEqual(bounds);
    expect(await title.boundingBox()).toEqual(top);
    expect(await close.boundingBox()).toEqual(button);
  }
  await page.locator("#ok").scrollIntoViewIfNeeded();
  await expect(page.locator("#ok")).toBeInViewport({ ratio: 0.99 });
  expect(await title.boundingBox()).toEqual(top);
  expect(await close.boundingBox()).toEqual(button);
  await pressClose(page, close);
  await page.click("#menu");
  await page.click("#stripGuide");
  await expect(title).toHaveText("リール配列");
  await expect(title).toHaveCSS("position", "static");
});
