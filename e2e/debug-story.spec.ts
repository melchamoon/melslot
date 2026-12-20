import type { Page } from "@playwright/test";
import { describe } from "../src/debug/draw-plans.ts";
import { initial } from "../src/engine/game.ts";
import type { Snapshot } from "../src/engine/types.ts";
import { forceDetails } from "./debug.ts";
import { productionURL } from "./ports.ts";
import { test, expect, fixQuestionRoll } from "./fixtures.ts";

const read = (page: Page): Promise<Snapshot> =>
  page.evaluate(() => JSON.parse(localStorage.getItem("melslot.v2")!));
async function stop(page: Page, order = "123") {
  for (const key of order) await page.keyboard.press(key);
}
async function prepare(page: Page) {
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.goto("/");
  await page.click("#menu");
  await page.click("#ok");
}

test("本番には最終色の選択欄を出さず、ローカルの未使用の虹指定を読み込まない", async ({
  page,
}) => {
  const details = describe("hold", {
    phase: "main",
    holdPeak: "5",
    move: "1",
  }).data;
  await page.addInitScript(
    (preset) => {
      if (!localStorage.getItem("melslot.v2"))
        localStorage.setItem("melslot.v2", JSON.stringify(preset));
      Math.random = () => 0.98;
    },
    {
      s: initial(),
      sound: false,
      levels: {},
      debug: { force: "hold", details },
    },
  );
  await page.goto(productionURL + "?debug=1&force=hold&holdPeak=5&move=red");
  await expect(
    page.locator("#debugToggle, #debugPanel, #draw-holdPeak, #draw-move"),
  ).toHaveCount(0);
  await page.click("#lowerPanel");
  const saved = await read(page);
  expect(saved.debug).toBeUndefined();
  expect(saved.s.spin?.forced).toBe(false);
  await stop(page);
  expect((await read(page)).s.hold).toBeNull();
});

import { finishReveal } from "./award-controls.ts";
test("320pxで全12カットを操作し、赤枠から必殺技へ。停止と復元で画角を引かない", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await prepare(page);
  await forceDetails(page, "hold", {
    phase: "main",
    hold: "judge",
    move: "5",
    cutIn: "red",
    holdPeak: "4",
    holdTotal: "4",
  });
  const pull = () => page.keyboard.press("Space");
  await pull();
  await stop(page);
  const art = page.locator("#stStory > img.ready"),
    lcd = page.locator(".lcd");
  for (let n = 1; n <= 12; n++) {
    if (n % 4 === 1) {
      await pull();
      if (n === 1) await finishReveal(page);
    } else await stop(page, "312"[(n - 2) % 4]);
    await expect(art).toHaveAttribute(
      "src",
      new RegExp("st-charge-" + n + "[.]jpg$"),
    );
    await expect(lcd).toHaveAttribute(
      "data-st-level",
      n <= 4 ? "1" : n <= 8 ? "3" : "4",
    );
    if (n === 6) {
      await page.reload();
      await expect(art).toHaveAttribute("src", /st-charge-6.jpg$/);
      await expect(lcd).toHaveAttribute("data-st-level", "3");
      expect(await art.evaluate((el) => el.getAnimations().length)).toBe(0);
    }
  }
  await expect(lcd).toHaveAttribute("data-st-level", "4");
  await lcd.screenshot({ path: info.outputPath("charge.png") });
  await pull();
  await expect(page.locator("#stStory .st-last-cut")).toHaveCount(0);
  await expect(page.locator("#stStory > b")).toHaveText("紅蓮ストローク");
  await expect(art).toHaveAttribute("src", /st-move-5.jpg$/);
  await expect(lcd).not.toHaveAttribute("data-st-level", /.+/);
  await lcd.screenshot({ path: info.outputPath("move.png") });
  for (const [i, k] of ["1", "2", "3"].entries()) {
    await expect(page.locator(".focus-lines")).toBeHidden();
    await stop(page, k);
    if (i === 0)
      await expect(
        page.locator(
          '#stStory .st-last-cut[data-cut="red"][data-face="string"]',
        ),
      ).toBeVisible();
    await expect
      .poll(() =>
        art.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a),
      )
      .toBeCloseTo([1.04, 1.065, 1.15][i], 3);
  }
  await expect(page.locator(".focus-lines")).toBeVisible();
  await expect(page.locator("#stStory .st-last-cut")).toHaveCount(0);
  const shout = page.locator("#suspense[data-shout] svg");
  await expect(shout).toHaveAccessibleName("響かせろ！");
  const last = shout.locator(".shout-beat").last();
  await expect(last).toHaveCSS("animation-delay", "0.112s");
  await lcd.screenshot({ path: info.outputPath("finish.png") });
  await page.reload();
  await expect(page.locator(".focus-lines")).toBeVisible();
  await expect(shout).toHaveAccessibleName("響かせろ！");
  await expect(last).toHaveCSS("animation-name", "none");
  await expect(page.locator("#stStory")).toHaveAttribute(
    "data-step",
    "suspense",
  );
  await expect(lcd).not.toHaveAttribute("data-st-level", /.+/);
  expect(
    await art.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a),
  ).toBeCloseTo(1.15);
});
for (const won of [true, false])
  test("失敗画面を復元後に復活技から再判定 " + won, async ({ page }) => {
    await prepare(page);
    await forceDetails(page, "hold", {
      phase: "main",
      hold: won ? "overturn" : "pursuit",
      ...(won ? { ultimate: "on" } : {}),
      move: "4",
      holdTotal: "2",
      holdLeft: "1",
    });
    const pull = () => page.keyboard.press("Space");
    for (let i = 0; i < 3; i++) {
      await pull();
      await stop(page);
    }
    await page.reload();
    await expect(page.locator("#failure")).toBeVisible();
    await pull();
    await expect(page.locator("#stStory .st-last-cut")).toHaveCount(0);
    await expect(page.locator("#stStory[data-pursuit] > b")).toHaveText(
      won ? "復活！ アルティメットユニゾン" : "復活！ 天空ハーモニクス",
    );
    await expect(page.locator(".lcd")).not.toHaveAttribute(
      "data-st-level",
      /.+/,
    );
    await stop(page, "1");
    await expect(
      page.locator(
        `#stStory .st-last-cut[data-cut="${won ? "rainbow" : "red"}"]`,
      ),
    ).toBeVisible();
    await stop(page, "23");
    await expect(page.locator(".focus-lines")).toBeVisible();
    await expect(
      page.locator("#suspense[data-shout] svg"),
    ).toHaveAccessibleName(won ? "決めろ、二人で！" : "響かせろ！");
    await page.reload();
    await pull();
    if (won) await finishReveal(page);
    await expect(page.locator(won ? "#awardArt" : "#failure")).toBeVisible();
    expect((await read(page)).s.rematch).toBeNull();
  });

for (const [move, line, gold] of [
  [1, "叩き込め！", false],
  [2, "響かせろ！", false],
  [3, "決めろ、二人で！", false],
  [4, "叩き込め！", false],
  [6, "決めろ、二人で！", false],
  [7, "叩き込め！", false],
  [8, "響かせろ！", false],
  [6, "最高の一音を、今！", true],
] as const) {
  test(`必殺技${move}の第3停止で${line}が液晶内に収まる`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await fixQuestionRoll(page, move === 1 ? 0.005 : 0.98);
    await prepare(page);
    await forceDetails(page, "hold", {
      phase: "st",
      hold: "judge",
      move: String(move),
      ...(gold ? { holdV: "on" } : {}),
      holdTotal: "2",
      holdLeft: "1",
    });
    for (let i = 0; i < 2; i++) {
      await page.keyboard.press("Space");
      await stop(page);
    }
    const shout = page.locator("#suspense[data-shout] svg");
    await expect(shout).toHaveAccessibleName(line);
    await expect(shout.locator(".shout-beat").first()).toHaveCSS(
      "stroke",
      move === 1 ? "rgb(173, 0, 36)" : "rgb(17, 22, 48)",
    );
    await shout.evaluate(async (el) => {
      await Promise.all(
        el.getAnimations({ subtree: true }).map((a) => a.finished),
      );
    });
    expect(
      await shout.evaluate((el) => {
        const box = el.getBoundingClientRect();
        return Array.from(el.querySelectorAll("text")).every((c) => {
          const rect = c.getBoundingClientRect();
          return (
            rect.left >= box.left &&
            rect.right <= box.right &&
            rect.top >= box.top &&
            rect.bottom <= box.bottom
          );
        });
      }),
    ).toBe(true);
    await page
      .locator(".lcd")
      .screenshot({ path: info.outputPath("shout.png") });
  });
}
