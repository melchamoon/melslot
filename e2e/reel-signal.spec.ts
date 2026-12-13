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
// animations separately so each engine paints the same instants.
function samples() {
  const reels = document.querySelector("#reels")!;
  const bloom = getComputedStyle(reels, "::after");
  const cells = Array.from(reels.querySelectorAll<HTMLElement>(".cell"));
  // Normalize the animated lamp and backdrop colours without assuming
  // that the browser serializes intermediate values as rgba().
  const ctx = document.createElement("canvas").getContext("2d")!;
  function pixel(color: string) {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 1, 1);
    return Array.from(ctx.getImageData(0, 0, 1, 1).data);
  }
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
      const levels = [0, 50, 100, 550, 600, 2450, 2500].map((t) => {
        pulse.currentTime = t;
        const style = getComputedStyle(cell);
        const lamp = getComputedStyle(cell, "::before");
        return {
          lamp: pixel(lamp.color),
          backdrop: pixel(style.backgroundColor),
          sources: (lamp.backgroundImage.match(/gradient\(/g) ?? []).length,
          sizes: lamp.backgroundSize
            .split(",")
            .slice(0, 2)
            .map((v) => v.trim()),
          ink: Number(getComputedStyle(cell.querySelector("img")!).opacity),
          surface: Number(style.opacity),
        };
      });
      return [
        {
          index,
          symbol: cell.dataset.symbol,
          levels,
          period: timing.duration,
          cycles: timing.iterations,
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
        expect(cell.cycles).toBe(25);
        const on = cell.levels[flower ? 0 : 1];
        const off = cell.levels[flower ? 1 : 0];
        const [r, g, b] = on.lamp;
        expect(flower ? b - r : r - b).toBeGreaterThan(80);
        expect(g).toBeGreaterThan(210);
        for (const [
          i,
          { surface, ink, lamp, backdrop, sources, sizes },
        ] of cell.levels.entries()) {
          expect(surface).toBe(1);
          expect(ink).toBe(1);
          expect(sources).toBe(5);
          expect(sizes).toEqual(["3.3% 48%", "3.3% 48%"]);
          const bright = flower === (i % 2 === 0);
          expect(lamp[3] / 255).toBeCloseTo(bright ? 1 : 22 / 255, 2);
          expect(backdrop[3]).toBe(255);
          expect(Math.max(...backdrop.slice(0, 3))).toBeLessThan(100);
          expect(backdrop[1]).toBeCloseTo((bright ? on : off).backdrop[1], 0);
        }
        const rise = on.backdrop[1] - off.backdrop[1];
        expect(rise).toBeGreaterThan(16);
        expect(rise).toBeLessThan(30);
      }
      await page.clock.runFor(2499);
      await expect(page.locator(".light-guide")).toHaveCount(0);
      await expect(frame).toHaveAttribute("data-reveal", "session");
      await expect(page.locator(".stops button:disabled")).toHaveCount(3);
      await page.clock.runFor(1);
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
