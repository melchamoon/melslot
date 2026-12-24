import type { Page } from "@playwright/test";
import type { GameState } from "../src/engine/types.ts";
import { premiereIds } from "../src/premiere.ts";
import { finishReveal } from "./award-controls.ts";
import { forceDetails, forceNext, openDebug } from "./debug.ts";
import { expect, test } from "./fixtures.ts";

const saved = (page: Page): Promise<GameState> =>
  page.evaluate(() => JSON.parse(window.testSave.getItem("melslot.v3")!).s);
const card = "#awardArt[data-confirmed][data-kind=judge]";
const rare = card + " > .award-premiere";
const pull = (page: Page) => page.click("#lowerPanel");
async function stop(page: Page) {
  for (const key of "213") await page.keyboard.press(key);
}

test.beforeEach(async ({ page }) => {
  const now = Date.UTC(2026, 1, 1);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
});
async function announce(page: Page, premiere: string, role?: string) {
  await forceDetails(page, "judge", { kind: "bonus", premiere });
  await pull(page);
  await stop(page);
  if (role) await forceNext(page, role);
  await pull(page);
  await finishReveal(page, "paused");
  await expect(page.locator(card + " strong")).toHaveText("ボーナス確定");
}

test("プレミアは告知の文字が出てから初めて読み込み、同じ文字・ナビのまま絵だけを替える", async ({
  page,
}, info) => {
  const asked: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/assets/premiere-")) asked.push(request.url());
  });
  // The debug menu shows the same pictures as thumbnails. Keep them out of
  // the cache so that the announcement has to ask for its own.
  const pictures = "**/assets/premiere-*";
  await page.route(pictures, (route) => route.abort());
  await forceDetails(page, "judge", { kind: "bonus", premiere: "studio" });
  await openDebug(page, "role");
  await page.reload();
  await page.unroute(pictures);
  asked.length = 0;
  await pull(page);
  await stop(page);
  expect(asked).toEqual([]);
  await pull(page);
  // Neither the reveal nor its timing gives the picture away.
  expect(asked).toEqual([]);
  await finishReveal(page, "paused");
  await expect(page.locator(card + " strong")).toHaveText("ボーナス確定");
  await expect(page.locator(rare)).toHaveAttribute(
    "src",
    /premiere-studio[.]jpg$/,
  );
  expect(asked).toHaveLength(1);
  // The usual picture stays underneath, so nothing flashes or darkens.
  await expect(page.locator(card + " > img")).toHaveCount(2);
  await page.clock.runFor(2000);
  const budget = await saved(page);
  await page
    .locator(".lcd")
    .screenshot({ path: info.outputPath("premiere.png") });
  await page.reload();
  await expect(page.locator(rare)).toHaveCount(1);
  await expect(page.locator(rare)).toHaveCSS("animation-name", "none");
  expect((await saved(page)).coins).toBe(budget.coins);
  await stop(page);
  await pull(page);
  await expect(page.locator("#judgeView")).toHaveAttribute(
    "data-step",
    "ready",
  );
  await expect(page.locator(".award-premiere")).toHaveCount(0);
  expect((await saved(page)).premiere).toBeUndefined();
});

test("プレミアの絵が届かなくても、通常の告知のまま操作を続けられる", async ({
  page,
}) => {
  await page.route("**/assets/premiere-*.jpg", (route) => route.abort());
  await announce(page, "plush");
  await expect(page.locator(card + " > img")).toHaveCount(1);
  await expect(page.locator(card + " > img")).toHaveAttribute(
    "src",
    /bonus-celebrate[.]jpg$/,
  );
  await stop(page);
  await pull(page);
  await expect(page.locator("#judgeView")).toHaveAttribute(
    "data-step",
    "ready",
  );
});

for (const width of [390, 320])
  test(
    "告知中のびっくりナビは確定の文字に重ならない " + width,
    async ({ page }, info) => {
      await page.setViewportSize({ width, height: 700 });
      await announce(page, "dream", "cherry");
      const nav = page.locator("#bonusOrder[data-rare]");
      await expect(nav).toBeVisible();
      await expect(page.locator(rare)).toHaveCount(1);
      await page.clock.runFor(2000);
      await page
        .locator(".lcd")
        .screenshot({ path: info.outputPath("nav.png") });
      const [order, words, lcd] = await Promise.all(
        ["#bonusOrder", card + " strong", ".lcd"].map((selector) =>
          page.locator(selector).boundingBox(),
        ),
      );
      expect(order!.y).toBeGreaterThanOrEqual(lcd!.y);
      expect(order!.y + order!.height).toBeLessThanOrEqual(words!.y);
    },
  );

test("デバッグの試写タブで通常と3種を見比べても、台の記録は変わらない", async ({
  page,
}) => {
  await openDebug(page, "films");
  const before = await saved(page).catch(() => undefined);
  for (const id of ["none", ...premiereIds]) {
    await openDebug(page, "films");
    await page.click('[data-notice="' + id + '"]');
    await expect(page.locator("#lowerPanel")).toHaveAttribute(
      "data-action",
      "start",
    );
    await page.keyboard.press("Space");
    await finishReveal(page, "paused");
    await expect(page.locator(card + " strong")).toHaveText("ボーナス確定");
    if (id === "none") await expect(page.locator(rare)).toHaveCount(0);
    else await expect(page.locator(rare)).toHaveAttribute("data-premiere", id);
    await openDebug(page, "films");
    await page.click("#endPreview");
    await expect(page.locator("#awardArt")).toBeHidden();
    expect(await saved(page).catch(() => undefined)).toEqual(before);
  }
});
