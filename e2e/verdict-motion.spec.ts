import type { Locator, Page } from "@playwright/test";
import { acceptAward } from "./award-controls.ts";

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

test("祭りのあと。祭りの二人より下で大見出しを先に、励ましを後から出す", async ({
  page,
}, info) => {
  await pin(page);
  await forceDetails(page, "extra", { result: "fail" });
  await turn(page);
  await expect(page.locator("#suspense")).toBeHidden();
  await page.keyboard.press("b");
  await page.keyboard.press("Space");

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

test("和楽器セッション突入は二段の見出し。左右の光粒だけで旧照明と虹文字なし", async ({
  page,
}, info) => {
  await pin(page);
  await forceNext(page, "extra");
  await turn(page);
  await acceptAward(page, "paused");
  const card = page.locator("#awardArt");
  const line = card.locator("> div");
  const glow = card.locator("> .entry-dust");
  await expect(line.locator("> *")).toHaveText([
    "和楽器セッション",
    "セッション成功で上位ライブRUSH！？",
  ]);
  await expect(card.locator(".award-lights")).toHaveCount(0);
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
  await expect(glow.locator("i")).toHaveCount(13);
  await page.reload();
  await expect(card).toHaveAttribute("data-restored", "");
  await expect(line.locator("> *")).toHaveText([
    "和楽器セッション",
    "セッション成功で上位ライブRUSH！？",
  ]);
  await expect(line).toHaveCSS("animation-name", "none");
  await expect(line).toHaveCSS("opacity", "1");
  await expect(card.locator("> img")).not.toHaveAttribute("data-entry-fade");
  await expect(card.locator("> img")).toHaveCSS("animation-name", "none");
  await expect(glow.locator("i")).toHaveCount(13);
  await expect(card.locator(".award-lights")).toHaveCount(0);
});

for (const kind of ["cz", "high", "extra"]) {
  test(
    kind + " 突入見出しの塗りと縁は次レバーで一緒に消える",
    async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await forceNext(page, kind);
      await turn(page);
      await acceptAward(page, "paused");
      await stop(page);
      await page.clock.runFor(900);
      const clip = await page.locator("#awardArt b").boundingBox();
      if (!clip) throw Error("セッション見出しがありません");
      // A computed gradient can be present even if Chrome painted only the
      // stroke. Compare the actual lit pixels before and after the handoff.
      const litPixels = async () => {
        const shot = await page.screenshot({ clip });
        return page.evaluate(async (png) => {
          const image = new Image();
          image.src = "data:image/png;base64," + png;
          await image.decode();
          const canvas = document.createElement("canvas");
          canvas.width = image.width;
          canvas.height = image.height;
          const ctx = canvas.getContext("2d")!;
          ctx.drawImage(image, 0, 0);
          const { data } = ctx.getImageData(0, 0, image.width, image.height);
          let count = 0;
          for (let i = 0; i < data.length; i += 4)
            if (data[i] + data[i + 1] + data[i + 2] > 600) count++;
          return count;
        }, shot.toString("base64"));
      };
      const before = await litPixels();
      expect(before).toBeGreaterThan(0);
      await page.keyboard.press("Space");
      const frame = page.locator(".scene-cut > .scene-frame");
      await frame.evaluate((el) => {
        for (const animation of el.getAnimations()) {
          animation.pause();
          animation.currentTime = 0;
        }
      });
      expect(await litPixels()).toBeGreaterThan(before * 0.85);
      await seek(frame, 210);
      const opacity = await frame.evaluate((el) =>
        Number(getComputedStyle(el).opacity),
      );
      expect(opacity).toBeGreaterThan(0);
      expect(opacity).toBeLessThan(1);
      await page.clock.runFor(400);
      await expect(frame).toHaveCount(0);
    },
  );
}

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
