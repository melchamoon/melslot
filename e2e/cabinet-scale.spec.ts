import type { Page } from "@playwright/test";
import { productionURL } from "./ports.ts";
import { test, expect } from "./fixtures.ts";

// Keep the 4K resize at 4K pixels on the mobile WebKit project as well.
test.use({ deviceScaleFactor: 1 });

async function checkFit(
  page: Page,
  debug: boolean,
  width: number,
  height: number,
  { top = 0, bottom = 0, left = 0, right = 0 } = {},
) {
  const edge = Math.max(left, right);
  const availableWidth = width - 2 * edge;
  const availableHeight = height - top - bottom;
  const target = Math.min(availableWidth, (availableHeight * 100) / 174);
  const sideBySide = debug && availableWidth - target >= 576;
  if (debug) {
    await expect(page.locator("#debugToggle")).toBeVisible({
      visible: !sideBySide,
    });
    await expect(page.locator("#debugPanel")).toBeVisible({
      visible: sideBySide,
    });
  }

  const box = await page.evaluate(() => {
    const root = document.documentElement;
    const bounds = (selector: string) =>
      document.querySelector(selector)!.getBoundingClientRect();
    const edges = (rect: DOMRect) => ({
      left: rect.left,
      right: rect.right,
      top: rect.top,
      bottom: rect.bottom,
      width: rect.width,
      height: rect.height,
    });
    const main = bounds("main");
    const panel = document
      .querySelector("#debugPanel")
      ?.getBoundingClientRect();
    const covered = [];
    const toggle = document
      .querySelector("#debugToggle")
      ?.getBoundingClientRect();
    for (const node of document.querySelectorAll(
      "header button:not(#debugToggle, [hidden]),#lever,.stops button,#lowerPanel",
    )) {
      const rect = node.getBoundingClientRect();
      // A tap near the corner must reach the same control as a tap in the center.
      if (
        toggle?.width &&
        toggle.left < rect.right &&
        toggle.right > rect.left &&
        toggle.top < rect.bottom &&
        toggle.bottom > rect.top
      )
        covered.push(
          "debugToggle / " + (node.id || node.getAttribute("aria-label")),
        );
      const front = document.elementFromPoint(
        rect.x + rect.width / 2,
        rect.y + rect.height / 2,
      );
      if (
        !node.contains(front) ||
        rect.width <= 0 ||
        rect.height <= 0 ||
        rect.left < main.left - 1 ||
        rect.right > main.right + 1 ||
        rect.top < main.top - 1 ||
        rect.bottom > main.bottom + 1
      )
        covered.push(node.id || node.getAttribute("aria-label"));
    }
    return {
      main: edges(main),
      panel: panel && edges(panel),
      overflowX: root.scrollWidth - root.clientWidth,
      overflowY: root.scrollHeight - root.clientHeight,
      screen: bounds(".lcd").width,
      reels: bounds(".frame").width,
      plate: bounds(".faceplate").height,
      covered,
    };
  });
  const cabinet = box.main;
  expect(cabinet.width).toBeCloseTo(target, 0);
  expect(cabinet.left + cabinet.width / 2).toBeCloseTo(width / 2, 0);
  expect(cabinet.top + cabinet.height / 2).toBeCloseTo(
    top + availableHeight / 2,
    0,
  );
  expect(cabinet.top).toBeGreaterThanOrEqual(top - 1);
  expect(cabinet.bottom).toBeLessThanOrEqual(height - bottom + 1);
  if (target < availableWidth)
    expect(cabinet.height).toBeCloseTo(availableHeight, 0);
  expect(box.overflowX).toBe(0);
  expect(box.overflowY).toBeLessThanOrEqual(1);
  expect(box.covered).toEqual([]);
  expect(box.screen).toBeCloseTo(target * 0.8188, 0);
  expect(box.reels).toBeCloseTo(target * 0.6162, 0);
  expect(box.plate).toBeCloseTo(target * 0.349, 0);
  if (sideBySide) {
    expect(box.panel!.left).toBeGreaterThan(cabinet.right);
    expect(box.panel!.right).toBeLessThanOrEqual(width - edge);
    expect(box.panel!.bottom).toBeLessThanOrEqual(height - bottom + 1);
  }
}

for (const debug of [false, true]) {
  test(
    (debug ? "デバッグ版" : "本番") +
      "は縦横の限界まで中央に広がり、回転中のリサイズでも操作できる",
    async ({ page }, info) => {
      await page.addInitScript(() => {
        Math.random = () => 0.98;
      });
      await page.setViewportSize({ width: 2552, height: 1274 });
      await page.goto(debug ? "/" : productionURL);
      await expect(page.locator("#games")).toHaveText("0");
      await expect(page.locator("#skills")).toBeHidden();
      if (!debug)
        await expect(page.locator("#debugPanel,#debugToggle")).toHaveCount(0);

      for (const [width, height] of [
        [2552, 1274],
        [1920, 1080],
        [1366, 768],
        [1024, 768],
        [1120, 1000],
        [768, 1024],
        [390, 844],
        [320, 568],
        [844, 390],
        [3840, 2160],
      ]) {
        await test.step(width + "×" + height, async () => {
          await page.setViewportSize({ width, height });
          await checkFit(page, debug, width, height);
        });
      }
      await page.locator("#lowerPanel").click();
      const spinning = page.locator(".spinning");
      await expect(spinning).toHaveCount(3);
      const stop = page.locator(".stops button");
      await stop.nth(2).click();
      await expect(spinning).toHaveCount(2);
      await page.setViewportSize({ width: 390, height: 844 });
      await checkFit(page, debug, 390, 844);
      await stop.first().click();
      await expect(spinning).toHaveCount(1);
      await page.setViewportSize({ width: 2552, height: 1274 });
      await checkFit(page, debug, 2552, 1274);
      await stop.nth(1).click();
      await expect(spinning).toHaveCount(0);
      await expect(page.locator("#games")).toHaveText("1");

      if (info.project.name === "chrome") {
        const session = await page.context().newCDPSession(page);
        for (const [width, height, top, right, bottom, left] of [
          [393, 852, 59, 0, 34, 0],
          [844, 390, 0, 0, 21, 59],
          [768, 1366, 0, 34, 0, 0],
        ]) {
          await page.setViewportSize({ width, height });
          const insets = { top, right, bottom, left };
          await session.send("Emulation.setSafeAreaInsetsOverride", { insets });
          await checkFit(page, debug, width, height, insets);
        }
        await session.detach();
      }
    },
  );
}
