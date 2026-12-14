import {
  flowerLanding,
  bonusLanding,
  lightSpan,
  releaseSpan,
} from "./reveal-times.ts";
import type { Page } from "@playwright/test";
import { initial, start, stop } from "../src/engine/game.ts";
import { test, expect } from "./fixtures.ts";
import { display, samples, visibility } from "./reel-pulse.ts";

async function prepare(
  page: Page,
  flag: "hold" | "cz" | "judge" | "chance",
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
      "melslot.v2",
      JSON.stringify({ s: state, sound: false, levels: {} }),
    );
    Math.random = () => 0.94;
  }, s);
  await page.goto("/");
}

const dark = { white: false, lamps: 0 };
for (const [flag, tone, end] of [
  ["hold", "silver", flowerLanding],
  ["cz", "cyan", flowerLanding],
  ["judge", "rainbow", bonusLanding],
] as const) {
  test(
    tone + "の逆回転着地で白く発光し、セッション柄だけが光って赤7は点滅しない",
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
        lamps: 3,
      });
      if (flag === "judge") {
        await visibility(page, true);
        await page.clock.fastForward(5000);
        expect(await page.evaluate(display)).toMatchObject({
          paused: 3,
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
      const emblems = lit.filter((c) => c.symbol === "7");
      const reds = lit.filter((c) => c.symbol === "0");
      const artwork = page.locator(
        '.cell.hit-lit[data-symbol="7"] > img[alt="セッション柄"]',
      );
      await expect(artwork).toHaveCount(3);
      for (const img of await artwork.all()) {
        await expect(img).toHaveAttribute("src", /reels\/bloom[.]svg$/);
        await expect(img).toHaveJSProperty("naturalWidth", 512);
      }
      expect(emblems.map((c) => c.index)).toEqual([1, 5, 9]);
      // The red sevens around the line stay steady.
      expect(reds).toEqual([]);
      await expect(
        page.locator('.cell[data-symbol="0"]').first(),
      ).not.toHaveCSS("animation-name", "reelPulse");
      for (const cell of lit) {
        const emblem = cell.symbol === "7";
        expect(cell.period).toBe(100);
        expect(cell.cycles).toBe(25);
        const on = cell.levels[emblem ? 0 : 1];
        const off = cell.levels[emblem ? 1 : 0];
        const [r, g, b] = on.lamp;
        expect(emblem ? b - r : r - b).toBeGreaterThan(80);
        expect(g).toBeGreaterThan(210);
        for (const [
          i,
          { surface, ink, lamp, backdrop, sources, sizes },
        ] of cell.levels.entries()) {
          expect(surface).toBe(1);
          expect(ink).toBe(1);
          expect(sources).toBe(5);
          expect(sizes).toEqual(["3.3% 48%", "3.3% 48%"]);
          const bright = emblem === (i % 2 === 0);
          expect(lamp[3] / 255).toBeCloseTo(bright ? 1 : 22 / 255, 2);
          expect(backdrop[3]).toBe(255);
          expect(Math.max(...backdrop.slice(0, 3))).toBeLessThan(100);
          expect(backdrop[1]).toBeCloseTo((bright ? on : off).backdrop[1], 0);
        }
        const rise = on.backdrop[1] - off.backdrop[1];
        expect(rise).toBeGreaterThan(16);
        expect(rise).toBeLessThan(30);
      }
      await page.clock.runFor(lightSpan - 1);
      await expect(page.locator(".light-guide")).toHaveCount(0);
      await expect(frame).toHaveAttribute("data-reveal", "session");
      await expect(page.locator(".stops button:disabled")).toHaveCount(3);
      await page.clock.runFor(1);
      await expect(frame).toHaveAttribute("data-reveal", "release");
      expect(await page.evaluate(display)).toMatchObject(dark);
      await page.clock.fastForward(releaseSpan);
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
  await prepare(page, "judge", "major");
  await page.click("#lowerPanel");
  await page.clock.fastForward(bonusLanding);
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
  await page.clock.fastForward(flowerLanding);
  expect(await page.evaluate(display)).toMatchObject({ white: true, lamps: 3 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(() => page.evaluate(display)).toMatchObject(dark);
});
