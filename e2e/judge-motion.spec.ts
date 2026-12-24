import type { Page } from "@playwright/test";
import type { GameState } from "../src/engine/types.ts";
import { liveJudgeAward } from "./award-state.ts";
import { seedSave } from "./save.ts";
import { expect, test } from "./fixtures.ts";

const judgeRoll = 0.98;
const view = "#judgeView";
const advance = (page: Page) => page.click("#lowerPanel");

async function load(page: Page, s: GameState) {
  await page.setViewportSize({ width: 320, height: 568 });
  await seedSave(page, { s, sound: false }, 0.98);
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready.then(() => true));
}

test("確定画面の次のレバーで、表紙と「レバーを叩け！」を一度に出し、人物と7の種類は見せない", async ({
  page,
}) => {
  await load(page, liveJudgeAward(judgeRoll));
  await advance(page);
  const stage = page.locator(view);
  const call = stage.locator(".judge-call");
  const title = stage.locator(".judge-title");
  await expect(stage).toHaveAttribute("data-step", "ready");
  await expect(stage).toHaveAttribute("data-cut", "call");
  await expect(page.locator(".spinning")).toHaveCount(0);
  await expect(stage.locator(".judge-poster")).toBeVisible();
  await expect(stage.locator(".judge-shots")).toBeHidden();
  await expect(stage.locator(".judge-badge")).toBeHidden();
  await expect(stage.locator(".judge-badge")).toBeEmpty();
  await expect(title).toHaveText("LIVE JUDGE");
  await expect(title).toBeVisible();
  await expect(call).toHaveText("レバーを叩け！oror");
  await expect(page.locator("#judgeView[data-kind], .judge-art")).toHaveCount(
    0,
  );
  const odds = call.locator(".judge-call-odds");
  await expect(odds).toHaveAttribute("role", "img");
  await expect(odds.locator("> span")).toHaveCount(3);
  for (const [n, src] of [/7-red/, /7-red/, /7-red/, /7-blue/].entries())
    await expect(odds.locator("img").nth(n)).toHaveAttribute("src", src);
  await expect(odds.locator("img")).toHaveCount(4);
  await expect(odds.locator("> span").nth(1).locator("img")).toHaveCount(2);
  await expect(call.locator("> b")).toHaveCSS(
    "animation-name",
    "judge-call-slam",
  );
  // The call holds still once it has landed.
  await expect
    .poll(
      () =>
        call
          .locator("> b")
          .evaluate((el) =>
            el.getAnimations().filter((a) => a.playState === "running"),
          )
          .then((a) => a.length),
      { timeout: 4000 },
    )
    .toBe(0);
  // The title and the call keep clear of each other and of the glass edge.
  for (const width of [320, 430]) {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 900 });
    const [lcd, name, words, choices] = await Promise.all(
      [".lcd", view + " .judge-title", view + " .judge-call > b"]
        .concat(view + " .judge-call-odds")
        .map((selector) =>
          // The words lean the same way, so compare them upright.
          page.locator(selector).evaluate((el: HTMLElement) => {
            el.style.transform = "none";
            const { y, height } = el.getBoundingClientRect();
            el.style.transform = "";
            return { y, height };
          }),
        ),
    );
    expect(name.y).toBeGreaterThanOrEqual(lcd.y);
    expect(name.y + name.height, String(width)).toBeLessThanOrEqual(words.y);
    expect(words.y + words.height).toBeLessThanOrEqual(choices.y);
    expect(choices.y + choices.height).toBeLessThanOrEqual(lcd.y + lcd.height);
  }
  await page.reload();
  await expect(stage).toHaveAttribute("data-cut", "call");
  await expect(call).toBeVisible();
  for (const still of [
    call.locator("> b"),
    title,
    stage.locator(".judge-poster"),
  ])
    await expect(still).toHaveCSS("animation-name", "none");
  await expect(page.locator("#judgeView[data-motion]")).toHaveCount(0);
});
