import type { Page } from "@playwright/test";
import { expect } from "./fixtures.ts";
import { bonusLanding, flowerStops } from "./reveal-times.ts";

// The animation recycles one twenty-symbol strip. Check the actual offset
// jump and the three symbols at each seam before counting it as a full lap.
export async function expectFlowerTravel(page: Page, jackpot = false) {
  const travel = await page.locator(".reel .strip").evaluateAll((els) =>
    els.map((strip) => {
      const [motion] = strip.getAnimations();
      const effect = motion.effect;
      if (!(effect instanceof KeyframeEffect))
        throw new Error("逆回転のキーフレームがありません");
      const duration = Number(effect.getTiming().duration);
      const frames = effect.getKeyframes();
      const seams = frames
        .filter(
          (f, i) => i > 0 && f.computedOffset === frames[i - 1].computedOffset,
        )
        .map((f) => f.computedOffset * duration);
      const windowAt = (index: number) =>
        [0, 1, 2].map((i) =>
          strip.children[index + i].getAttribute("data-symbol"),
        );
      motion.pause();
      motion.currentTime = 0;
      const start = strip.getBoundingClientRect();
      let covered = true;
      function position(ms: number) {
        motion.currentTime = ms;
        const last = strip.lastElementChild!.getBoundingClientRect();
        const top = strip.getBoundingClientRect().top;
        covered &&= top <= start.top && last.bottom >= start.bottom;
        return ((start.top - top) * 3) / start.height;
      }
      const resets = seams.map((ms) => position(ms - 0.1) - position(ms + 0.1));
      const cells = [0, 0.25, 0.5, 0.75, 0.96, 1].map((time) => {
        const ms = duration * time;
        // A sample can be exactly on a seam. Always inspect its new window.
        const at = seams.some((t) => Math.abs(t - ms) < 0.05) ? ms + 0.1 : ms;
        return position(at) + 20 * seams.filter((t) => t <= at).length;
      });
      return {
        cells,
        covered,
        duration,
        length: strip.childElementCount,
        resets,
        first: windowAt(0),
        next: windowAt(20),
      };
    }),
  );
  expect(travel).toHaveLength(3);
  expect(travel.map((t) => t.duration).sort((a, b) => a - b)).toEqual(
    jackpot ? [bonusLanding, bonusLanding, bonusLanding] : flowerStops,
  );
  for (const {
    cells,
    covered,
    duration,
    length,
    resets,
    first,
    next,
  } of travel) {
    expect(covered).toBe(true);
    expect(length).toBeGreaterThanOrEqual(24);
    expect(length).toBeLessThan(44);
    expect(next).toEqual(first);
    for (const jump of resets) expect(jump).toBeCloseTo(20, 1);
    const [start, quarter, middle, late, rebound, end] = cells;
    expect(start).toBe(0);
    expect(quarter).toBeGreaterThan(start);
    expect(middle).toBeGreaterThan(quarter);
    expect(late).toBeGreaterThan(middle);
    expect(end).toBeGreaterThan(late);
    if (jackpot) {
      expect(rebound).toBeGreaterThan(late);
      expect(rebound).toBeLessThan(end);
    } else expect(rebound).toBeGreaterThan(end);
    const local = length - 4;
    expect(end).toBeCloseTo(local + resets.length * 20, 1);
    const distance = Math.round(end);
    expect((1000 * distance) / (20 * duration)).toBeGreaterThanOrEqual(2.25);
    // Keep the previous average speed if it was faster, adding only
    // complete laps to reach the first valid landing on the same flower.
    const previous = jackpot
      ? local + 40
      : ((local + 20) * duration) / (duration - 680);
    const minimum = Math.max((2.25 * 20 * duration) / 1000, previous);
    expect(distance).toBeGreaterThanOrEqual(minimum);
    expect(distance).toBeLessThan(minimum + 20);
  }
}
