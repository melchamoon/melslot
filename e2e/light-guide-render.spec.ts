import type { Page } from "@playwright/test";
import { initial, start, stop } from "../src/engine/game.ts";
import { guideDuration } from "../src/guide-timing.ts";
import { openDebug } from "./debug.ts";
import { expectEngraving } from "./engraving.ts";
import { expect, test } from "./fixtures.ts";

function detail() {
  // The presentation ends with the 36 pulses, or earlier when the reel
  // clock removes the plate.
  const plate = document.querySelector(".light-guide");
  const pulses = plate?.querySelector(".guide-engraving")?.getAnimations();
  if (!plate || !pulses?.some((a) => a.playState === "running")) return -1;
  const wire = plate.querySelector<HTMLCanvasElement>(".guide-core")!;
  const ctx = wire.getContext("2d")!;
  // The upper-left corner has no part of the character. It gains etched
  // points only when the full-resolution secondary pass is transferred.
  const dots = ctx.getImageData(0, 0, 120, 100).data;
  let sparkles = 0;
  for (let i = 3; i < dots.length; i += 4) if (dots[i]) sparkles++;
  return sparkles;
}

// The etched points must replace the first light while the same plate is
// still pulsing. That presentation, not a fixed budget, bounds how many
// frames the split drawing may take; the timeout only stops a stall.
async function awaitEtching(page: Page) {
  let state = "";
  await expect
    .poll(
      async () => {
        const sparkles = await page.evaluate(detail);
        state = sparkles < 0 ? "gone" : sparkles > 80 ? "etched" : "drawing";
        return state;
      },
      { intervals: [20, 35, 50, 80], timeout: 2 * guideDuration },
    )
    .not.toBe("drawing");
  expect(state, "点滅が終わる前に点刻が届く").toBe("etched");
}

for (const fallback of [false, true]) {
  test(
    (fallback ? "分割描画" : "通常描画") +
      "でも初回レバーで顔を出し、点刻の追加で点滅を巻き戻さない",
    async ({ page }) => {
      const s = initial();
      expect(start(s, "cz", () => 0.92)).toBe(true);
      for (const key of [0, 1, 2]) expect(stop(s, key)).toBe(true);
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.addInitScript(
        ({ state, blocked }) => {
          localStorage.setItem(
            "melslot.v2",
            JSON.stringify({ s: state, sound: false, levels: {} }),
          );
          if (blocked)
            Object.defineProperty(window, "Worker", { value: undefined });
          // Startup draws the outcome-independent layers one task at a
          // time. Count those zero-delay tasks so the lever can follow them.
          const native = window.setTimeout.bind(window);
          let pending = 0;
          const soon = (
            handler: TimerHandler,
            delay?: number,
            ...rest: unknown[]
          ) => {
            if (typeof handler !== "function" || Number(delay) > 0)
              return native(handler, delay, ...rest);
            pending++;
            return native(() => {
              try {
                Reflect.apply(handler, window, rest);
              } finally {
                pending--;
              }
            });
          };
          Object.defineProperty(window, "setTimeout", { value: soon });
          Object.defineProperty(window, "pendingSoon", { get: () => pending });
        },
        { state: s, blocked: fallback },
      );
      await page.goto("/");
      await expect(page.locator("#suspense")).toBeVisible();
      await expect(page.locator(".light-guide")).toHaveCount(0);
      // The lever cost below is for a prepared plate. A lever that beats
      // the startup drawing paints the layers itself, checked separately.
      await expect(page.locator("#startupLoading")).toHaveCount(0);
      await page.waitForFunction(
        () => Reflect.get(window, "pendingSoon") === 0,
      );
      const first = await page.evaluate(() => {
        const panel = document.querySelector<HTMLButtonElement>("#lowerPanel")!;
        const before = performance.now();
        panel.click();
        const elapsed = performance.now() - before;
        const plate = document.querySelector('.light-guide[data-tone="cyan"]')!;
        const core = plate.querySelector<HTMLCanvasElement>(".guide-core")!;
        const ctx = core.getContext("2d")!;
        const face = ctx.getImageData(360, 316, 26, 1).data;
        let jaw = 0;
        for (let i = 3; i < face.length; i += 4) jaw += face[i] / 255;
        const shimmer = plate
          .querySelector(".guide-engraving")!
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
      await awaitEtching(page);
      await expect(page.locator(".light-guide")).toHaveCount(1);
      expect(
        await page
          .locator(".guide-engraving")
          .evaluate((node) =>
            node.getAnimations().some((a) => a.id === "initial-shimmer"),
          ),
      ).toBe(true);
      // From the jaw into the cheek, the prism fades beyond the white wire.
      const [edge, near, far] = await page
        .locator(".guide-prism")
        .evaluate((node) => {
          if (!(node instanceof HTMLCanvasElement))
            throw Error("導光板の色面がありません");
          const ctx = node.getContext("2d")!;
          const row = ctx.getImageData(372, 316, 29, 1).data;
          return [0, 8, 28].map((x) => row[4 * x + 3]);
        });
      expect(edge).toBeGreaterThan(near);
      expect(near).toBeGreaterThan(far);
      expect(far).toBeGreaterThan(0);
      await expectEngraving(page);
    },
  );
}

test("描いておく前の初回レバーでも、その場で描いて顔を出す", async ({
  page,
}) => {
  const s = initial();
  expect(start(s, "cz", () => 0.92)).toBe(true);
  for (const key of [0, 1, 2]) expect(stop(s, key)).toBe(true);
  await page.addInitScript((state) => {
    localStorage.setItem(
      "melslot.v2",
      JSON.stringify({ s: state, sound: false, levels: {} }),
    );
  }, s);
  // Hold every timer, so the startup drawing never runs before the lever.
  const now = Date.now();
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60_000);
  await page.goto("/");
  await expect(page.locator("#suspense")).toBeVisible();
  await page.locator("#lowerPanel").click();
  const first = await page
    .locator('.light-guide[data-tone="cyan"]')
    .evaluate((plate) => {
      const core = plate.querySelector<HTMLCanvasElement>(".guide-core")!;
      const ctx = core.getContext("2d")!;
      const face = ctx.getImageData(360, 316, 26, 1).data;
      let jaw = 0;
      for (let i = 3; i < face.length; i += 4) jaw += face[i] / 255;
      return {
        jaw,
        layers: plate.querySelectorAll("canvas").length,
        early: ctx.getImageData(0, 0, 120, 100).data.some((x) => x !== 0),
      };
    });
  expect(first.jaw).toBeGreaterThan(1.4);
  expect(first.jaw).toBeLessThan(3.5);
  expect(first.layers).toBe(4);
  expect(first.early).toBe(false);
});

test("単独プレビューも線画だけを3秒36回点滅させる", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await openDebug(page, "films");
  await page.click("#previewGuide");
  await expect(page.locator('.light-guide[data-tone="rainbow"]')).toBeVisible();
  await expectEngraving(page);
});

for (const blank of [false, true]) {
  test(
    blank
      ? "透明な仕上げが届いても最初の線を消さず点刻を描き直す"
      : "再読込後の虹の初回レバーで、画素を先読みしなくても色と白の両方が残る",
    async ({ page }) => {
      const state = initial();
      expect(start(state, "judge", () => 0.92)).toBe(true);
      for (const i of [0, 1, 2]) expect(stop(state, i)).toBe(true);
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.goto("/");
      await page.setViewportSize({ width: 390, height: 844 });
      await page.evaluate((s) => {
        localStorage.setItem(
          "melslot.v2",
          JSON.stringify({ s, sound: false, levels: {} }),
        );
      }, state);
      await page.reload();
      await expect(page.locator("#suspense")).toBeVisible();
      if (blank) {
        await page.evaluate(() => {
          // Deliver two correctly sized but empty plates. Do not inspect
          // the canvases until after the real receive callback has run.
          window.Worker = class extends Worker {
            override postMessage() {
              queueMicrotask(() => {
                const data = [
                  new Uint8ClampedArray(960 * 540 * 4),
                  new Uint8ClampedArray(960 * 540 * 4),
                ];
                this.onmessage?.(new MessageEvent("message", { data }));
                const strokes = [
                  ...document.querySelectorAll<HTMLCanvasElement>(
                    ".guide-prism,.guide-core",
                  ),
                ].every((canvas) => {
                  const row = canvas
                    .getContext("2d")!
                    .getImageData(360, 316, 26, 1).data;
                  return row.some((value, i) => i % 4 === 3 && value > 0);
                });
                document.documentElement.dataset.heldStroke = String(strokes);
              });
            }
          };
        });
      }
      await page.locator("#lowerPanel").click();
      if (blank)
        await expect(page.locator("html")).toHaveAttribute(
          "data-held-stroke",
          "true",
        );
      // Let the plate play before any pixel is read. Bound the wait by the
      // presentation itself rather than by a fixed budget.
      const played = await page.waitForFunction(
        () => {
          const pulse = document
            .querySelector(".light-guide > .guide-engraving")
            ?.getAnimations()[0];
          if (pulse?.playState !== "running") return "gone";
          return Number(pulse.currentTime) >= 450 && "played";
        },
        undefined,
        { timeout: 2 * guideDuration },
      );
      expect(await played.jsonValue(), "導光板が450ms点滅する").toBe("played");
      await awaitEtching(page);
      const split = await page.locator(".guide-current").evaluate((node) => {
        if (!(node instanceof HTMLCanvasElement))
          throw Error("走光がありません");
        const row = node.getContext("2d")!.getImageData(360, 316, 26, 1).data;
        for (let i = 0; i < row.length; i += 4) {
          if (row[i + 3] > 128 && Math.abs(row[i] - row[i + 2]) > 50)
            return true;
        }
        return false;
      });
      expect(split).toBe(true);
      await expectEngraving(page);
    },
  );
}
