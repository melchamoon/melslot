import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures.ts";
import { forceDetails, forceNext } from "./debug.ts";

const guide = ".lcd > .light-guide";
async function press(page: Page, keys = "123") {
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
  for (const key of keys) await page.keyboard.press(key);
}
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0.99;
  });
  await page.goto("/");
});

test("奏者・ロック段階・色を保持。途中で解けたロックや失敗では導光板を出さない", async ({
  page,
}) => {
  const lock = page.locator("#lock");
  for (const [level, color] of [
    ["1", "white"],
    ["2", "green"],
  ]) {
    await forceDetails(page, "cz", {
      result: "miss",
      game: "5",
      role: "bell",
      lock: level,
      color,
      actor: "N",
    });
    await page.click("#lowerPanel");
    await expect(lock).toHaveAttribute("data-lock-color", color);
    await expect(lock).toContainText("ナギ");
    await expect(lock).toContainText("LOCK 1");
    await expect(lock).not.toContainText(/リプレイ|ベル|スイカ|セッション目/);
    await press(page, "3");
    if (level === "2") {
      await page.reload();
      await expect(lock).toHaveAttribute("data-lock-color", color);
      await expect(lock).toContainText("LOCK 2");
    } else await expect(lock).toBeHidden();
    await press(page, "1");
    await expect(lock).toBeHidden();
    await press(page, "2");
    await expect(page.locator(guide)).toHaveCount(0);
  }
});

test("CZの即告知は第3停止で1回だけ点灯。復元後の残りGとAT移行時には再点灯しない", async ({
  page,
}) => {
  await forceDetails(page, "high", {
    result: "now",
    game: "7",
    lock: "3",
    color: "red",
    actor: "M",
  });
  await page.click("#lowerPanel");
  await expect(page.locator("#lock")).toContainText("めるちゃも");
  await press(page, "21");
  await expect(page.locator("#lock")).toContainText("FREEZE");
  await expect(page.locator(guide)).toHaveCount(0);
  await page.reload();
  await press(page, "3");
  await expect(page.locator(guide)).toHaveCount(1);
  await expect(page.locator("#phrase")).toHaveClass(/won/);
  await expect(page.locator(".frame")).not.toHaveClass(/awarded/);
  await page.reload();
  await expect(page.locator(guide)).toHaveCount(0);
  await page.click("#lowerPanel");
  await expect(page.locator("#lock")).toBeHidden();
  await press(page);
  await expect(page.locator(guide)).toHaveCount(0);
  await expect(page.locator("#at")).toHaveText("1");
});

test("上位CZの後告知と復活は動画に重ねて点灯し、タップは動画まで届く", async ({
  page,
}) => {
  const movie = page.locator(".lcd > video");
  for (const result of ["late", "revive"]) {
    await forceDetails(
      page,
      "extra",
      result === "late" ? { result, game: "9", role: "replay" } : { result },
    );
    await page.click("#lowerPanel");
    if (result === "late") {
      await press(page);
      await expect(page.locator(guide)).toHaveCount(0);
      await expect(page.locator("#phrase")).not.toHaveClass(/won/);
      await page.reload();
      await page.click("#lowerPanel");
    }
    await press(page, "31");
    await expect(page.locator("#lock")).toContainText(
      result === "late" ? "FREEZE" : "ENCORE",
    );
    await press(page, "2");
    await expect(page.locator(guide)).toHaveCSS("pointer-events", "none");
    await expect(movie).toBeVisible();
    await movie.click();
    await expect(movie).toBeHidden();
    await expect(page.locator(guide)).toHaveCount(0);
  }
});

test("ATのボーナス確定時に点灯し、演出オフと視差効果の抑制時は出さない", async ({
  page,
}) => {
  await forceNext(page, "at");
  await page.click("#lowerPanel");
  await press(page);
  await expect(page.locator(guide)).toHaveCount(0);
  await page.locator(".lcd > video").click();
  await forceNext(page, "bonus");
  await page.click("#lowerPanel");
  await press(page);
  const plate = page.locator(guide);
  await expect(plate.locator(".guide-burst")).toHaveCount(1);
  const title = page.locator('.lcd > .filmTitle[data-film="bonus"]');
  await expect(title).toBeVisible();
  const z = (el: Element) => Number(getComputedStyle(el).zIndex);
  expect(await title.evaluate(z)).toBeGreaterThan(await plate.evaluate(z));
  await page.click("#lowerPanel");
  await expect(plate).toHaveCount(0);
  await expect(title).toHaveCount(0);
  await page.click("#menu");
  await page.selectOption("#moviesMode", "off");
  await page.click("#ok");
  for (const reduced of [false, true]) {
    if (reduced) {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.click("#menu");
      await page.selectOption("#moviesMode", "all");
      await page.click("#ok");
    }
    await forceDetails(page, "cz", { result: "now", game: "2", lock: "3" });
    await page.click("#lowerPanel");
    await press(page);
    await expect(page.locator(guide)).toHaveCount(0);
    await expect(page.locator("#phrase")).toHaveClass(/won/);
  }
});

test("軽量設定でも当選の白芯と虹を残し、次のレバーで点灯を終了する", async ({
  page,
}) => {
  await page.click("#menu");
  await page.selectOption("#moviesMode", "major");
  await page.click("#ok");
  await forceDetails(page, "cz", { result: "now", game: "2", lock: "3" });
  await page.click("#lowerPanel");
  await press(page);
  const plate = page.locator(guide);
  await expect(plate.locator(".guide-core, .guide-prism")).toHaveCount(2);
  await expect(plate.locator(".guide-burst, i")).toHaveCount(0);
  await page.click("#lowerPanel");
  await expect(plate).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(3);
});
