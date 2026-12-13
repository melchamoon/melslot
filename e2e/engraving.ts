import type { Page } from "@playwright/test";
import { expect } from "./fixtures.ts";

// Only the engraving may pulse. Measure both strokes on the face itself,
// independently of the lamp-chase, rim light or bright travelling glints.
export async function expectEngraving(page: Page) {
  // Sample every bright and dark half at its center, plus both sides of
  // the first and last edges. Avoid relying on rounded 66.67 ms intervals.
  const times = [
    ...Array.from({ length: 90 }, (_, i) => ((i + 0.5) * 1000) / 30),
    1,
    32,
    34,
    65,
    68,
    2932,
    2935,
    2965,
    2968,
    2999,
  ];
  const seen = await page.locator(".light-guide").evaluate((glass, samples) => {
    const art = glass.querySelector<HTMLElement>(":scope > .guide-engraving")!;
    const pulse = art
      .getAnimations()
      .find(
        (a) =>
          a instanceof CSSAnimation && a.animationName === "guide-filament",
      );
    if (!pulse) throw Error("導光板の線画が点滅していません");
    const timing = pulse.effect!.getTiming();
    function stroke(selector: string) {
      const surface = art.querySelector<HTMLCanvasElement>(selector);
      if (!surface || !surface.getClientRects().length) return 0;
      const style = getComputedStyle(surface);
      if (style.visibility !== "visible" || Number(style.opacity) === 0)
        return 0;
      const pixels = surface
        .getContext("2d")!
        .getImageData(333, 316, 53, 1).data;
      let weight = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (Math.max(pixels[i], pixels[i + 1], pixels[i + 2]) > 128)
          weight += pixels[i + 3] / 255;
      }
      return weight;
    }
    const white = stroke(".guide-core");
    const color = stroke(".guide-prism");
    // Seek within the same task. Wall time and worker scheduling should not
    // decide which side of each 1/30 s edge a browser happens to sample.
    const previous = pulse.currentTime;
    const opacity = samples.map((t) => {
      pulse.currentTime = t;
      return Number(getComputedStyle(art).opacity);
    });
    pulse.currentTime = previous;
    return {
      duration: timing.duration,
      count: timing.iterations,
      layers: glass
        .getAnimations({ subtree: true })
        .filter(
          (a) =>
            a instanceof CSSAnimation && a.animationName === "guide-filament",
        ).length,
      trace: !!art.querySelector(".guide-current"),
      fixedShade: !!glass.querySelector(":scope > .guide-shade path"),
      outside: !art.querySelector(".guide-shade,.guide-burst,i"),
      white,
      color,
      opacity,
    };
  }, times);
  expect(seen.duration).toBeCloseTo(1000 / 15, 2);
  expect(seen).toMatchObject({
    count: 45,
    layers: 1,
    trace: true,
    fixedShade: true,
    outside: true,
  });
  expect(seen.white).toBeGreaterThan(1.4);
  expect(seen.white).toBeLessThan(3.5);
  expect(seen.color).toBeGreaterThan(seen.white);
  for (const [i, ms] of times.entries()) {
    expect(seen.opacity[i], ms + "ms の導光板の濃さ").toBeCloseTo(
      Math.floor((ms * 30) / 1000) % 2 === 0 ? 1 : 0.03,
      3,
    );
  }
}
