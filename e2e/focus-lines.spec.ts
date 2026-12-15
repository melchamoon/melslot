import type { Page } from "@playwright/test";
import { applyPracticeDetails } from "../src/debug/practice.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import { expect, test } from "./fixtures.ts";

const lines = ".lcd > .focus-lines";
// The camera pans with transform. Only the focus uses the scale property.
async function zoom(page: Page, selector: string) {
  return page.locator(selector).evaluate((el) => {
    const { scale } = getComputedStyle(el);
    return scale === "none" ? 1 : Number(scale);
  });
}
// An ST still keeps its own push and multiplies the focus into transform.
async function lens(page: Page, selector: string) {
  return page
    .locator(selector)
    .evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a);
}
async function save(page: Page, s: GameState) {
  await page.evaluate((state) => {
    localStorage.setItem(
      "melslot.v2",
      JSON.stringify({ s: state, sound: false, levels: {} }),
    );
  }, s);
  await page.reload({ waitUntil: "domcontentloaded" });
}

test("課題曲3G目の停止後は二人を中央に収め、次のレバーで通常の画角に戻る", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.goto("/");
  const s = initial();
  expect(start(s, "practice8", () => 0.98)).toBe(true);
  applyPracticeDetails(s, "practice8", {
    game: 16,
    songGame: 1,
    prize: "",
    track: "duo",
    previous: [1, 0, 0, 0, 2, 0, 0, 0],
  });
  for (const i of [2, 1, 0]) expect(stop(s, i)).toBe(true);
  expect(start(s, "miss", () => 0.98)).toBe(true);
  await save(page, s);
  await expect(page.locator(".spinning")).toHaveCount(3);
  const count = page.locator("#count");
  for (let game = 0; game < 3; game++) {
    if (game) await page.keyboard.press("Space");
    for (const key of "213") {
      await expect(page.locator(lines)).toBeHidden();
      expect(await zoom(page, "#backdrop")).toBe(1);
      await page.keyboard.press(key);
    }
  }
  const label = await count.boundingBox();
  await expect(page.locator("#suspense")).toHaveText("最後の一音は…!?");
  await expect(page.locator(lines)).toBeVisible();
  await expect.poll(() => zoom(page, "#backdrop")).toBeCloseTo(0.74, 3);
  expect(await count.boundingBox()).toEqual(label);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator(lines)).toBeVisible();
  expect(await zoom(page, "#backdrop")).toBeCloseTo(0.74, 3);
  await page.click("#lowerPanel");
  await expect(page.locator("#suspense")).toBeHidden();
  await expect(page.locator(lines)).toBeHidden();
  expect(await zoom(page, "#backdrop")).toBe(1);
});

test("ST最終Gの停止後はギターの奏者を中央に移し、集中線は画像と縁の間に出る", async ({
  page,
}) => {
  const s: GameState = {
    ...initial(),
    mode: "rush",
    phase: "main",
    at: 1,
    games: 84,
    left: 12,
    points: 125,
    track: "guitar",
    hold: {
      total: 5,
      left: 1,
      part: -1,
      story: "answer",
      cut: "none",
      peak: 4,
    },
  };
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.goto("/");
  await save(page, s);
  await page.keyboard.press("3");
  await page.keyboard.press("Space");
  const still = "#stStory > img.ready";
  await expect(
    page.locator("#stStory[data-step=final] > img.ready"),
  ).toBeVisible();
  const push = await page
    .locator("#stStory")
    .evaluate((el) => Number(el.style.getPropertyValue("--st-push") || 1));
  for (const key of "12") await page.keyboard.press(key);
  await expect(page.locator(lines)).toBeHidden();
  await expect(page.locator(still)).toHaveCSS("translate", "none");
  await page.keyboard.press("3");
  await expect(page.locator("#suspense")).toBeVisible();
  // Over an ST still the lines live in the story layer, under its rim.
  await expect(page.locator(lines)).toBeHidden();
  expect(
    await page
      .locator("#stStory")
      .evaluate((el) => getComputedStyle(el, "::after").zIndex),
  ).toBe("-1");
  await expect.poll(() => lens(page, still)).toBeCloseTo(push * 1.1, 3);
  await expect(page.locator(still)).toHaveCSS("translate", "24%");
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator("#suspense")).toBeVisible();
  await expect.poll(() => lens(page, still)).toBeCloseTo(push * 1.1, 3);
  await expect(page.locator(still)).toHaveCSS("translate", "24%");
});
