import { initial, start, stop } from "../src/engine/game.ts";
import { expect, test } from "./fixtures.ts";

function detail() {
  const plate = document.querySelector(".light-guide")!;
  const wire = plate.querySelector<HTMLCanvasElement>(".guide-core")!;
  const ctx = wire.getContext("2d")!;
  // The upper-left corner has no part of the character. It gains etched
  // points only when the full-resolution secondary pass is transferred.
  const dots = ctx.getImageData(0, 0, 120, 100).data;
  let sparkles = 0;
  for (let i = 3; i < dots.length; i += 4) if (dots[i]) sparkles++;
  return sparkles;
}

for (const fallback of [false, true]) {
  test(
    (fallback ? "分割描画" : "通常描画") +
      "でも初回レバーで顔を出し、点刻の追加で点滅を巻き戻さない",
    async ({ page }) => {
      const s = initial();
      s.moviesMode = "all";
      expect(start(s, "cz", () => 0.92)).toBe(true);
      for (const key of [0, 1, 2]) expect(stop(s, key)).toBe(true);
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.addInitScript(
        ({ state, blocked }) => {
          localStorage.setItem(
            "melslot.v1",
            JSON.stringify({ s: state, sound: false, levels: {} }),
          );
          if (blocked)
            Object.defineProperty(window, "Worker", { value: undefined });
        },
        { state: s, blocked: fallback },
      );
      await page.goto("/");
      await expect(page.locator("#suspense")).toBeVisible();
      await expect(page.locator(".light-guide")).toHaveCount(0);
      const first = await page.evaluate(() => {
        const panel = document.querySelector<HTMLButtonElement>("#lowerPanel")!;
        const before = performance.now();
        panel.click();
        const elapsed = performance.now() - before;
        const plate = document.querySelector('.light-guide[data-tone="cyan"]')!;
        const core = plate.querySelector<HTMLCanvasElement>(".guide-core")!;
        const ctx = core.getContext("2d")!;
        const face = ctx.getImageData(333, 316, 53, 1).data;
        let jaw = 0;
        for (let i = 3; i < face.length; i += 4) jaw += face[i] / 255;
        const shimmer = core
          .getAnimations()
          .find(
            (a) =>
              a instanceof CSSAnimation && a.animationName === "guide-filament",
          )!;
        shimmer.id = "initial-shimmer";
        return {
          elapsed,
          jaw,
          layers: plate.querySelectorAll("canvas").length,
          early: ctx.getImageData(0, 0, 120, 100).data.some((x) => x !== 0),
        };
      });
      expect(first.elapsed).toBeLessThan(100);
      expect(first.jaw).toBeGreaterThan(1.4);
      expect(first.jaw).toBeLessThan(3.5);
      expect(first.layers).toBe(4);
      expect(first.early).toBe(false);
      await expect
        .poll(() => page.evaluate(detail), {
          intervals: [20, 35, 50, 80],
          timeout: 1800,
        })
        .toBeGreaterThan(80);
      await expect(page.locator(".light-guide")).toHaveCount(1);
      expect(
        await page
          .locator(".guide-core")
          .evaluate((node) =>
            node.getAnimations().some((a) => a.id === "initial-shimmer"),
          ),
      ).toBe(true);
    },
  );
}
