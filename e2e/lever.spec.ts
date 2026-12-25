import { test, expect } from "./fixtures.ts";
import { forceNext, toggleAuto } from "./debug.ts";
import { freeze } from "./title-stage.ts";
import type { Page } from "@playwright/test";

test.use({ hasTouch: true, reducedMotion: "no-preference" });

async function prepare(page: Page) {
  await page.goto("/");
  await forceNext(page, "miss");
  const lever = page.locator("#lever");
  await lever.evaluate((el) => {
    el.dataset.strikes = "0";
    el.addEventListener("animationstart", (event) => {
      if (
        event instanceof AnimationEvent &&
        event.animationName === "leverStrike"
      )
        el.dataset.strikes = String(Number(el.dataset.strikes) + 1);
    });
  });
  return lever;
}

test("下部パネルは発光せず、開始した時だけタップ位置に関係なくレバーが動く", async ({
  page,
}) => {
  const lever = await prepare(page);

  const panel = page.locator("#lowerPanel");
  const style = () =>
    panel.evaluate((el) => {
      const { backgroundColor, boxShadow, filter } = getComputedStyle(el);
      return { backgroundColor, boxShadow, filter };
    });
  const idle = await style();
  await panel.hover();
  await page.mouse.down();
  expect(await style()).toEqual(idle);
  await expect(lever).toHaveAttribute("data-strikes", "0");
  await page.mouse.up();
  await expect(lever).toHaveAttribute("data-strikes", "1");

  for (const [i, input] of ["#lever", "#lowerPanel", "Space"].entries()) {
    for (let k = 0; k < 3; k++) await panel.tap();
    await expect(lever).toHaveAttribute("data-strikes", String(i + 1));
    await forceNext(page, "miss");
    if (input === "Space") await page.keyboard.press(input);
    else await page.tap(input);
    await expect(page.locator(".spinning")).toHaveCount(3);
    await expect(lever).toHaveAttribute("data-strikes", String(i + 2));
  }
});

test("MAX BET ではレバーを動かさず、続けて操作するとその場で次の回転を開始", async ({
  page,
}) => {
  const lever = await prepare(page);
  await page.tap("#menu");
  await page.tap("#ok");
  const panel = page.locator("#lowerPanel");
  await page.keyboard.press("b");
  await expect(lever).toHaveAttribute("data-strikes", "0");
  await panel.tap();
  await expect(lever).toHaveAttribute("data-strikes", "1");
  for (let k = 0; k < 3; k++) await panel.tap();
  await page.keyboard.press("b");
  await expect(panel).toHaveAttribute("data-action", "start");
  await expect(lever).toHaveAttribute("data-strikes", "1");
  await panel.tap();
  await expect(panel).toHaveAttribute("data-action", "stop");
  await expect(lever).toHaveAttribute("data-strikes", "2");
  await expect(page.locator(".spinning")).toHaveCount(3);
});

test("オートの最初の回転でもレバーが動く", async ({ page }) => {
  await page.clock.install();
  const lever = await prepare(page);
  // Auto play never waits for the test. Hold it within its first spin, or a
  // slow browser is games ahead before the count is read.
  await freeze(page);
  await toggleAuto(page);
  await expect(lever).toHaveAttribute("data-strikes", "0");
  await page.clock.runFor(320);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(lever).toHaveAttribute("data-strikes", "1");
});
