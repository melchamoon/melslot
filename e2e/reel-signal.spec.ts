import type { Page } from "@playwright/test";
import { initial, start, stop } from "../src/engine/game.ts";
import { test, expect } from "./fixtures.ts";

async function prepare(
  page: Page,
  flag: "hold" | "cz" | "bonus" | "chance",
  mode: "all" | "major" = "all",
) {
  const now = Date.UTC(2026, 1, 1);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const s = initial();
  s.moviesMode = mode;
  start(s, flag, () => 0.92);
  for (const i of [0, 1, 2]) stop(s, i);
  await page.addInitScript((state) => {
    localStorage.setItem(
      "melslot.v1",
      JSON.stringify({ s: state, sound: false, levels: {} }),
    );
    Math.random = () => 0.94;
  }, s);
  await page.goto("/");
}

function display() {
  const reels = document.querySelector("#reels")!;
  const bloom = getComputedStyle(reels, "::after");
  const lamps = Array.from(reels.querySelectorAll(".cell"))
    .map((cell) => getComputedStyle(cell))
    .filter((style) => style.animationName === "reelPulse");
  return {
    white: bloom.animationName === "reelBloom",
    lamps: lamps.length,
    paused: lamps.filter((lamp) => lamp.animationPlayState === "paused").length,
    bloomPaused: bloom.animationPlayState === "paused",
  };
}

// The game clock determines the window for the reveal. Seek the CSS
// animations separately so each engine paints the same three instants.
function samples() {
  const reels = document.querySelector("#reels")!;
  const bloom = getComputedStyle(reels, "::after");
  const cells = Array.from(reels.querySelectorAll<HTMLElement>(".cell"));
  // Browsers serialize interpolated colours differently. Measure the alpha
  // of the painted outline without assuming a particular colour syntax.
  const ctx = document.createElement("canvas").getContext("2d")!;
  return {
    fill: bloom.backgroundColor,
    duration: parseFloat(bloom.animationDuration),
    repeats: bloom.animationIterationCount,
    lit: cells.flatMap((cell, index) => {
      const pulse = cell
        .getAnimations()
        .find(
          (a) => a instanceof CSSAnimation && a.animationName === "reelPulse",
        );
      if (!pulse) return [];
      pulse.pause();
      const timing = pulse.effect!.getTiming();
      const levels = [0, 50, 100, 550, 600].map((t) => {
        pulse.currentTime = t;
        const style = getComputedStyle(cell);
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = style.outlineColor;
        ctx.fillRect(0, 0, 1, 1);
        return {
          edge: ctx.getImageData(0, 0, 1, 1).data[3] / 255,
          surface: Number(style.opacity),
          width: parseFloat(style.outlineWidth),
        };
      });
      return [
        {
          index,
          symbol: cell.dataset.symbol,
          levels,
          period: timing.duration,
          phase: timing.delay,
        },
      ];
    }),
  };
}
async function visibility(page: Page, hidden: boolean) {
  await page.evaluate((value) => {
    Object.defineProperty(document, "hidden", { configurable: true, value });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
}
const dark = { white: false, lamps: 0 };
for (const [flag, tone, end] of [
  ["hold", "silver", 1000],
  ["cz", "cyan", 1000],
  ["bonus", "rainbow", 2000],
] as const) {
  test(
    tone + "の逆回転着地で白く発光し、花と赤7が交互に光る",
    async ({ page }) => {
      await prepare(page, flag);
      const frame = page.locator(".frame");
      expect(await page.evaluate(display)).toMatchObject(dark);
      await page.click("#lowerPanel");
      await page.clock.fastForward(end - 1);
      await expect(frame).toHaveAttribute("data-reveal", "align");
      expect(await page.evaluate(display)).toMatchObject(dark);
      await page.clock.fastForward(1);
      await expect(frame).toHaveAttribute("data-reveal", "session");
      await expect(frame).toHaveAttribute("data-glow", tone);
      expect(await page.evaluate(display)).toMatchObject({
        white: true,
        lamps: 7,
      });
      if (flag === "bonus") {
        await visibility(page, true);
        await page.clock.fastForward(5000);
        expect(await page.evaluate(display)).toMatchObject({
          paused: 7,
          bloomPaused: true,
        });
        await visibility(page, false);
        expect(await page.evaluate(display)).toMatchObject({ paused: 0 });
      }
      const { fill, duration, repeats, lit } = await page.evaluate(samples);
      expect(fill).toBe("rgb(255, 255, 255)");
      expect(repeats).toBe("1");
      expect(duration).toBeGreaterThan(0);
      expect(duration).toBeLessThanOrEqual(0.16);
      const flowers = lit.filter((c) => c.symbol === "7");
      const reds = lit.filter((c) => c.symbol === "0");
      expect(flowers.map((c) => c.index)).toEqual([1, 5, 9]);
      expect(reds.map((c) => c.index)).toEqual([0, 2, 8, 10]);
      for (const cell of lit) {
        const flower = cell.symbol === "7";
        expect(cell.period).toBe(100);
        expect(cell.phase).toBe(flower ? 0 : -50);
        for (const [i, { edge, surface, width }] of cell.levels.entries()) {
          expect(surface).toBe(1);
          expect(width).toBeGreaterThan(0);
          expect(width).toBeLessThanOrEqual(3);
          expect(edge).toBeCloseTo(flower === (i % 2 === 0) ? 0.66 : 0.5, 2);
        }
      }
      await page.clock.fastForward(2870 - end);
      await expect(frame).toHaveAttribute("data-reveal", "release");
      expect(await page.evaluate(display)).toMatchObject(dark);
      await page.clock.fastForward(130);
      await expect(page.locator(".reel.spinning")).toHaveCount(3);
      expect(await page.evaluate(display)).toMatchObject(dark);
    },
  );
}

test("通常の弱セッション目は払い出しの点灯だけを保つ", async ({ page }) => {
  await prepare(page, "chance");
  await expect(page.locator('.cell.hit-lit[data-symbol="7"]')).toHaveCount(1);
  expect(await page.evaluate(display)).toMatchObject(dark);
  await page.click("#lowerPanel");
  await expect(page.locator(".reel.spinning")).toHaveCount(3);
  expect(await page.evaluate(display)).toMatchObject(dark);
});

test("軽量モードでは着地中もリールを点滅させない", async ({ page }) => {
  await prepare(page, "bonus", "major");
  await page.click("#lowerPanel");
  await page.clock.fastForward(2000);
  await expect(page.locator(".frame")).toHaveAttribute(
    "data-reveal",
    "session",
  );
  await expect(page.locator(".cell.hit-lit")).toHaveCount(3);
  expect(await page.evaluate(display)).toMatchObject(dark);
});

test("動きを減らす設定への変更で全体光と交互点滅を消す", async ({ page }) => {
  await prepare(page, "cz");
  await page.click("#lowerPanel");
  await page.clock.fastForward(1000);
  expect(await page.evaluate(display)).toMatchObject({ white: true, lamps: 7 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(() => page.evaluate(display)).toMatchObject(dark);
});
