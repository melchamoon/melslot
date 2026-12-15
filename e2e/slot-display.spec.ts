import type { Page } from "@playwright/test";
import { forceNext } from "./debug.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import { enterBonus } from "./bonus-entry.ts";
import { test, expect } from "./fixtures.ts";

async function noJudgement(page: Page) {
  await expect(page.locator("#lanes, #judge, .lcd .combo")).toHaveCount(0);
  // FULL COMBO is a separate practice-story cue.
  await expect(page.locator(".lcd")).not.toContainText(
    /GREAT|PERFECT|GOOD|FAST|SLOW|(?<!FULL )COMBO/i,
  );
}

test("通常時はリズム記録の設定・成立役を問わず第3停止まで判定を出さない", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Math.random = () => 0.99;
  });
  await page.goto("/");
  for (const enabled of [true, false]) {
    await page.click("#menu");
    await page.setChecked("#rhythm", enabled);
    await page.click("#ok");
    for (const role of ["miss", "replay", "bell"]) {
      await forceNext(page, role);
      await page.click("#lowerPanel");
      await expect(page.locator("main")).toHaveAttribute("data-zone", "normal");
      await noJudgement(page);
      for (const key of "231") {
        await page.keyboard.press(key);
        await noJudgement(page);
      }
      expect(
        await page.evaluate(
          () => JSON.parse(localStorage.getItem("melslot.v2")!).s.lastRole,
        ),
      ).toBe(role);
    }
  }
});

for (const [flag, stage] of [
  ["miss", "通常時"],
  ["boost", "楽屋予告2G目"],
  ["practice8", "ドラム練習"],
  ["songDrum", "ドラムの課題曲"],
  ["cz", "セッション"],
  ["at", "プロローグBONUS"],
  ["hold", "初回STのストーリー"],
  ["bonus", "赤7シングルのBIG BONUS"],
] as const) {
  test(
    stage + "の回転中を復元し、譜面や判定を出さずに3停止で15枚",
    async ({ page }) => {
      const state = initial();
      state.moviesMode = "off";
      if (flag === "bonus") enterBonus(state, flag);
      else {
        start(state, flag, () => 0.9);
        for (const i of [0, 1, 2]) stop(state, i);
      }
      // The entry card covers the first turn. Check the session itself on the second.
      if (flag === "cz") {
        start(state, "miss", () => 0.9);
        for (const i of [0, 1, 2]) stop(state, i);
      }

      start(state, "bell", () => 0.7);
      expect(state.spin).toMatchObject({ role: "bell", stopped: [] });
      if (flag === "bonus") expect(state.spin!.nav).toHaveLength(3);
      else expect(state.spin!.nav).toBeNull();
      const order = state.spin!.nav ?? [0, 1, 2];
      // Seed the isolated page before its first and only navigation.
      await page.addInitScript((s) => {
        if (!localStorage.getItem("melslot.v2"))
          localStorage.setItem(
            "melslot.v2",
            JSON.stringify({ s, sound: false, levels: {} }),
          );
      }, state);
      await page.goto("/");
      await expect(page.locator(".stops button:enabled")).toHaveCount(3);
      if (state.spin?.nav) {
        for (const [i, reel] of order.entries())
          await expect(page.locator(".stops button").nth(reel)).toHaveAttribute(
            "data-nav",
            String(i + 1),
          );
      }
      if (flag === "boost") {
        await expect(page.locator("#boost")).toHaveCount(0);
        await expect(page.locator(".lyric")).toBeVisible();
        await expect(page.locator("main")).not.toHaveAttribute(
          "data-location",
          "green-room",
        );
      }
      if (flag === "practice8")
        await expect(page.locator("#practiceRail")).toBeVisible();
      if (flag === "cz") {
        await expect(page.locator("#phrase")).toHaveCount(0);
        await expect(page.locator("#count")).toHaveText("残り 7 G");
      }
      if (flag === "hold") {
        await expect(page.locator("#stStory[data-step='1']")).toBeVisible();
        await expect(page.locator(".lcd")).toHaveAttribute(
          "data-st-level",
          "1",
        );
        await expect(page.locator(".st-steps, .st-progress")).toHaveCount(0);
        await expect(page.locator("#hold")).toHaveCount(0);
      }
      if (flag === "songDrum")
        await expect(page.locator("#songSteps")).toBeVisible();
      await noJudgement(page);
      for (const [i, reel] of order.entries()) {
        await page.keyboard.press(String(reel + 1));
        await expect(page.locator(".stops button:enabled")).toHaveCount(2 - i);
        await noJudgement(page);
      }
      await expect(page.locator("#pay")).toHaveText("15");
    },
  );
}
