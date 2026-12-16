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

const cases = [
  {
    peak: 3,
    total: 4,
    won: false,
    roll: 0.01549,
    hot: true,
    label: "緑枠・外れ・赤字幕",
  },
  {
    peak: 4,
    total: 5,
    won: false,
    roll: 0.0155,
    hot: false,
    label: "赤枠・外れ・白字幕",
  },
  {
    peak: 4,
    total: 5,
    won: true,
    roll: 0.04,
    hot: true,
    label: "赤枠・当選・赤字幕",
  },
  {
    peak: 4,
    total: 5,
    won: true,
    roll: 0.08,
    hot: false,
    label: "赤枠・当選・白字幕",
  },
  {
    peak: 5,
    total: 6,
    won: true,
    roll: 0.04,
    hot: true,
    label: "虹枠・当選・赤字幕",
  },
  {
    peak: 5,
    total: 6,
    won: true,
    roll: 0,
    hot: false,
    guaranteed: true,
    label: "V確定・白字幕",
  },
] as const;

for (const fixture of cases) {
  const { peak, total, won, roll, hot, label } = fixture;
  const guaranteed = "guaranteed" in fixture ? fixture.guaranteed : undefined;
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
        story: guaranteed ? "unison" : "answer",
        guaranteed,
        cut: "none",
        peak,
        ...(won ? { right: { floor: "bonus" } } : {}),
      },
    };
    await page.addInitScript((subtitleRoll) => {
      Math.random = () => 0.98;
      const getRandomValues = crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues = (values) => {
        if (values instanceof Uint32Array && values.length === 1) {
          if (sessionStorage.getItem("restoring-question"))
            throw new Error("復元中に字幕色を再抽選した");
          values[0] = Math.ceil(subtitleRoll * 2 ** 32);
          return values;
        }
        return getRandomValues(values);
      };
    }, roll);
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
    if (guaranteed) await expect(question).toHaveText("最高の一音を、今！");
    const stroke = hot ? "rgb(201, 76, 86)" : "rgb(18, 25, 39)";
    await expect(question.locator("b")).toHaveCSS(
      "-webkit-text-stroke-color",
      stroke,
    );
    await expect.poll(() => lens(page, still)).toBeCloseTo(push, 3);
    await page.evaluate(() => {
      sessionStorage.setItem("restoring-question", "1");
    });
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
