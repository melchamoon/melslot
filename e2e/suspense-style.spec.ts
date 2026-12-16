import type { Page } from "@playwright/test";
import { applyPracticeDetails } from "../src/debug/practice.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import { expect, test } from "./fixtures.ts";

// The backdrop uses transform for its camera pan.
async function zoom(page: Page, selector: string) {
  return page.locator(selector).evaluate((el) => {
    const { scale } = getComputedStyle(el);
    return scale === "none" ? 1 : Number(scale);
  });
}
// The ST still keeps its own lens for each rim color.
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

test("課題曲3G目の停止後は絵の倍率を保って字幕を出し、次のレバーで消す", async ({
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
      await expect(page.locator("#suspense")).toBeHidden();
      expect(await zoom(page, "#backdrop")).toBe(1);
      await page.keyboard.press(key);
    }
  }
  const label = await count.boundingBox();
  await expect(page.locator("#suspense")).toHaveText("最後の一音は…!?");
  await expect(page.locator("#suspense b")).toHaveCSS(
    "-webkit-text-stroke-color",
    "rgb(18, 25, 39)",
  );
  expect(await zoom(page, "#backdrop")).toBe(1);
  expect(await count.boundingBox()).toEqual(label);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator("#suspense")).toBeVisible();
  expect(await zoom(page, "#backdrop")).toBe(1);
  await page.click("#lowerPanel");
  await expect(page.locator("#suspense")).toBeHidden();
  expect(await zoom(page, "#backdrop")).toBe(1);
});

for (const { peak, total, won, label } of [
  { peak: 3, total: 4, won: false, label: "緑の外れ" },
  { peak: 4, total: 5, won: false, label: "赤の外れ" },
  { peak: 4, total: 5, won: true, label: "赤の当選" },
  { peak: 5, total: 6, won: true, label: "虹の当選" },
] as const) {
  test(`ST最終Gの字幕と枠、画像の倍率を復元する（${label}）`, async ({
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
        total,
        left: 1,
        part: -1,
        story: "answer",
        cut: "none",
        peak,
        ...(won ? { right: { floor: "bonus" } } : {}),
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
    const lcd = page.locator(".lcd");
    await expect(
      page.locator("#stStory[data-step=final] > img.ready"),
    ).toBeVisible();
    await expect(lcd).toHaveAttribute("data-st-level", String(peak));
    const push = await page
      .locator("#stStory")
      .evaluate((el) => Number(el.style.getPropertyValue("--st-push") || 1));
    for (const key of "12") await page.keyboard.press(key);
    const question = page.locator("#suspense");
    await expect(question).toBeHidden();
    await page.keyboard.press("3");
    await expect(question).toBeVisible();
    expect(
      await page.evaluate(
        () => JSON.parse(localStorage.getItem("melslot.v2")!).s.verdict.won,
      ),
    ).toBe(won);
    const stroke = peak === 4 ? "rgb(201, 76, 86)" : "rgb(18, 25, 39)";
    await expect(question.locator("b")).toHaveCSS(
      "-webkit-text-stroke-color",
      stroke,
    );
    await expect.poll(() => lens(page, still)).toBeCloseTo(push, 3);
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(question).toBeVisible();
    await expect(lcd).toHaveAttribute("data-st-level", String(peak));
    await expect(question.locator("b")).toHaveCSS(
      "-webkit-text-stroke-color",
      stroke,
    );
    await expect.poll(() => lens(page, still)).toBeCloseTo(push, 3);
  });
}
