import type { Locator, Page } from "@playwright/test";
import { acceptAward } from "./award-controls.ts";
import { freezeHold } from "./reveal-times.ts";
import { forceDetails, forceNext } from "./debug.ts";
import { expect, fixQuestionRoll, test } from "./fixtures.ts";

test.beforeEach(async ({ page }) => {
  const now = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() => {
    Math.random = () => 0.95;
  });
  await fixQuestionRoll(page, 0.98);
  await page.goto("/");
});

// Freeze only the new CSS actors. The game and the lever animation
// continue to use the test clock, independent of screenshot latency.
async function pin(page: Page) {
  await page.addStyleTag({
    content: `#suspense *, #failure > *, #failure::before, #awardArt * {
      animation-play-state: paused !important;
    }`,
  });
}
async function stop(page: Page) {
  for (const key of "231") await page.keyboard.press(key);
}
async function turn(page: Page) {
  await page.keyboard.press("Space");
  await stop(page);
}
async function seek(card: Locator, time: number) {
  await card.evaluate((e, ms) => {
    for (const actor of e.getAnimations({ subtree: true }))
      actor.currentTime = ms;
  }, time);
}

test("祭りのあと。屋上の二人より下で大見出しを先に、励ましを後から出す", async ({
  page,
}, info) => {
  await pin(page);
  await forceDetails(page, "extra", { result: "fail" });
  await turn(page);
  await expect(page.locator("#suspense")).toBeHidden();
  await page.keyboard.press("b");
  await page.keyboard.press("Space");
  // The last game always freezes before the failure.
  await expect(page.locator(".frame")).toHaveAttribute("data-reveal", "freeze");
  await page.clock.runFor(freezeHold);
  const card = page.locator("#failure");
  await expect(card).toHaveCSS("opacity", "1");
  await seek(card, 100);
  expect(
    await card
      .locator("b")
      .evaluate((e) => Number(getComputedStyle(e).opacity)),
  ).toBeGreaterThan(0.4);
  await expect(card.locator("small")).toHaveCSS("opacity", "0");
  await seek(card, 500);
  await expect(card.locator("small")).toHaveCSS("opacity", "1");
  const layout = await card.evaluate((e) => {
    const area = e.getBoundingClientRect();
    const title = e.querySelector("b")!.getBoundingClientRect();
    const detail = e.querySelector("small")!.getBoundingClientRect();
    return {
      free: (title.top - area.top) / area.height,
      inside:
        title.right <= area.right &&
        detail.right <= area.right &&
        detail.top > title.bottom,
    };
  });
  expect(layout.free).toBeGreaterThan(0.58);
  expect(layout.inside).toBe(true);
  await page
    .locator(".lcd")
    .screenshot({ path: info.outputPath("encouragement.png") });
  await stop(page);
  await expect(card.locator("b")).toHaveText("和楽器セッション失敗");
  await page.reload();
  await expect(card.locator("b")).toHaveCSS("animation-name", "none");
});

test("和楽器セッション突入は演出名と結果の一行。左右の光粒だけで旧照明と虹文字なし", async ({
  page,
}, info) => {
  await pin(page);
  await forceNext(page, "extra");
  await turn(page);
  await acceptAward(page, "paused");
  const card = page.locator("#awardArt");
  const line = card.locator("> div");
  const glow = card.locator("> .wagakki-glow");
  await expect(line.locator("> *")).toHaveText(["和楽器セッション", "突入！"]);
  await expect(line.locator("> b")).toHaveAttribute("data-role", "name");
  await expect(line.locator("> span")).toHaveAttribute("data-role", "result");
  await expect(line.locator("> span")).toHaveAttribute("data-text", "突入！");
  await expect(line.locator("> span")).not.toHaveAttribute("data-headline");
  await expect(glow).toHaveAttribute("aria-hidden", "true");
  await expect(glow).toHaveCSS("pointer-events", "none");
  await expect(glow.locator("i")).toHaveCount(26);
  await expect(glow.locator("i").first()).toHaveCSS(
    "animation-name",
    "wagakki-glow",
  );
  await expect(card.locator(".award-lights")).toHaveCount(0);
  await expect(line).toHaveCSS("animation-name", "wagakki-line");
  await expect(card.locator("> img")).toHaveCSS("animation-name", "none");
  const rainbow = await line
    .locator("> span")
    .evaluate(
      (e) =>
        getComputedStyle(e, "::before").animationName === "polished-letters",
    );
  expect(rainbow).toBe(false);
  // The gold copy covers the word itself, not the old banner ornament.
  const overlay = await line.locator("> b").evaluate((e) => {
    const after = getComputedStyle(e, "::after");
    return [after.content, after.backgroundClip, after.width === "7cqw"];
  });
  expect(overlay).toEqual(['"和楽器セッション" / ""', "text", false]);
  await expect(card.locator("> img")).toBeVisible();
  await seek(card, 980);
  await page
    .locator(".lcd")
    .screenshot({ path: info.outputPath("extra-line.png") });
  await page.keyboard.press("1");
  await expect(page.locator(".spinning")).toHaveCount(2);
  await expect(card).toBeVisible();
  await expect(glow.locator("i")).toHaveCount(26);
  await page.reload();
  await expect(card).toHaveAttribute("data-restored", "");
  await expect(line.locator("> *")).toHaveText(["和楽器セッション", "突入！"]);
  await expect(line).toHaveCSS("animation-name", "none");
  await expect(line).toHaveCSS("opacity", "1");
  await expect(card.locator("> img")).not.toHaveAttribute("data-entry-fade");
  await expect(card.locator("> img")).toHaveCSS("animation-name", "none");
  await expect(glow.locator("i")).toHaveCount(26);
  await expect(card.locator(".award-lights")).toHaveCount(0);
});

test("judge の幕開けは左右の固有照明と虹の題字", async ({ page }, info) => {
  await pin(page);
  await forceNext(page, "judge");
  await turn(page);
  await acceptAward(page, "paused");
  const card = page.locator("#awardArt");
  const lights = card.locator(".award-lights");
  await expect(lights).toHaveAttribute("aria-hidden", "true");
  await expect(lights).toHaveCSS("pointer-events", "none");
  await expect(lights.locator(".award-crown")).toHaveCount(2);
  await expect(lights.locator(".award-crown").first()).toHaveCSS(
    "animation-name",
    "curtain-call",
  );
  await expect(card.locator(".wagakki-glow")).toHaveCount(0);
  const rainbow = await card
    .locator("span")
    .evaluate(
      (e) =>
        getComputedStyle(e, "::before").animationName === "polished-letters",
    );
  expect(rainbow).toBe(true);
  await expect(card.locator("> img")).toBeVisible();
  await seek(card, 980);
  await page
    .locator(".lcd")
    .screenshot({ path: info.outputPath("judge-wings.png") });
  await page.keyboard.press("1");
  await expect(page.locator(".spinning")).toHaveCount(2);
  await expect(card).toBeVisible();
  await page.reload();
  await expect(card).toHaveAttribute("data-restored", "");
  await expect(lights).toBeHidden();
});
