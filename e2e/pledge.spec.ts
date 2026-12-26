import type { Page } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import { enterDaily } from "../src/daily-stage.ts";
import type { GameState } from "../src/engine/types.ts";

import { finishReveal } from "./award-controls.ts";
import { openDebug, forceNext } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { savedGame, seedSave } from "./save.ts";
import { observeTakes, readyTakes } from "./takes.ts";

async function open(page: Page, state: Partial<GameState> = {}) {
  await page.setViewportSize({ width: 390, height: 844 });
  await observeTakes(page);
  await seedSave(
    page,
    { s: { ...initial(), since: 50, games: 50, ...state }, sound: true },
    0.98,
  );
  await page.goto("/");
  await readyTakes(page);
}
async function press(page: Page, keys = "123") {
  for (const key of keys) await page.keyboard.press(key);
}
test("当選レバーから開始し、停止・再読込では進まず最終Gの次のレバーで逆回転と導光板", async ({
  page,
}) => {
  await open(page, { daily: enterDaily("night") });
  const canvas = page.locator("#parody");
  for (let i = 1; i <= 5; i++) {
    await forceNext(page, i === 1 ? "middleCherry" : "miss");
    await page.keyboard.press("Space");
    await expect(canvas).toHaveAttribute("data-turn", String(i));
    await expect(page.locator(".light-guide,.frame[data-reveal]")).toHaveCount(
      0,
    );
    await press(page, "1");
    if (i === 1) await page.reload();
    await expect(canvas).toHaveAttribute("data-id", "notebook");
    await press(page, "23");
    await expect(canvas).toHaveAttribute("data-turn", String(i));
    expect((await savedGame(page)).parody?.turn).toBe(i);
  }
  await page.reload();
  await expect(canvas).toHaveAttribute("data-turn", "5");
  await page.keyboard.press("Space");
  await expect(page.locator(".frame")).toHaveAttribute("data-reveal", "align");
  await expect(page.locator(".light-guide")).toBeVisible();
  await expect(canvas).toBeVisible();
  await expect(canvas).toHaveAttribute("data-outgoing", "");
  await expect(canvas).toHaveCSS("z-index", "4");
  await finishReveal(page);
  await expect(canvas).toHaveCount(0);
  await expect(page.locator("#awardArt")).toContainText("ボーナス確定");
});
test("デバッグで選んだ甘党神拳を再生", async ({ page }) => {
  await open(page);
  await openDebug(page, "parody");
  await expect(page.locator("[data-parody]")).toHaveCount(16);
  await page.click('[data-parody="shinken"]');
  await page.click("#lowerPanel");
  await expect(page.locator("#parody")).toHaveAttribute("data-id", "shinken", {
    timeout: 12000,
  });
  const canvas = page.locator("#parody");
  for (let turn = 1; turn <= 10; turn++) {
    if (turn !== 1) await page.click("#lowerPanel");
    await expect(page.locator(".spinning")).toHaveCount(3);
    await expect(canvas).toHaveAttribute("data-turn", String(turn));
    await press(page);
    await expect(page.locator(".spinning")).toHaveCount(0);
    await expect(canvas).toHaveAttribute("data-turn", String(turn));
  }
  await page.click("#lowerPanel");
  await expect(page.locator(".light-guide")).toBeVisible();
  await expect(canvas).toBeVisible();
  await expect(canvas).toHaveAttribute("data-outgoing", "");
  await expect(canvas).toHaveCSS("z-index", "4");
  await finishReveal(page);
  await expect(page.locator("#awardArt")).toContainText("ボーナス確定");
  await press(page);
  await expect(page.locator(".spinning")).toHaveCount(0);
  await page.click("#lowerPanel");
  await expect(page.locator("#judgeView")).toHaveAttribute(
    "data-step",
    "ready",
  );
});

for (const award of ["judge", "legend"] as const)
  test(
    "当選先が違っても、ボーナス確定からLIVE JUDGEまで同じ画面で進む " + award,
    async ({ page }) => {
      await open(page, { pledge: { left: 1, award } });
      await forceNext(page, "miss");
      await page.keyboard.press("Space");
      await expect(page.locator(".spinning")).toHaveCount(3);
      await press(page);
      await forceNext(page, "miss");
      await page.keyboard.press("Space");
      // The card comes out only after the reverse spin.
      await finishReveal(page);
      const card = page.locator("#awardArt[data-confirmed]");
      await expect(card.locator("strong")).toHaveText("ボーナス確定");
      await expect(card.locator("img")).toHaveAttribute(
        "src",
        /bonus-celebrate\.jpg$/,
      );
      await expect(page.locator("#stage")).toHaveText("ボーナス");
      await expect(page.locator("#count")).toHaveText("");
      await expect(page.locator(".frame")).not.toHaveAttribute("data-reveal");
      await press(page);
      await page.keyboard.press("Space");
      await expect(page.locator("#judgeView")).toHaveAttribute(
        "data-step",
        "ready",
      );
      await expect(page.locator(".spinning")).toHaveCount(0);
      await expect(page.locator("#stage")).toHaveText("LIVE JUDGE");
      await expect(page.locator("#count")).toHaveText("");
    },
  );

test("パロディ選択後はレバーを待ち、回転後も停止操作を待つ", async ({
  page,
}) => {
  await page.clock.install();
  await open(page);
  await openDebug(page, "parody");
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
  await page.click('[data-parody="notebook"]');
  await page.clock.runFor(3500);
  await expect(page.locator(".spinning")).toHaveCount(0);
  await expect(page.locator("#parody")).toHaveCount(0);
  await page.keyboard.press("Space");
  await expect(page.locator(".spinning")).toHaveCount(3);
  await page.clock.runFor(1500);
  await expect(page.locator(".spinning")).toHaveCount(3, { timeout: 1000 });
  await expect(page.locator("#parody")).toHaveAttribute("data-turn", "1");
  await page.keyboard.press("1");
  await expect(page.locator(".spinning")).toHaveCount(2);
});
