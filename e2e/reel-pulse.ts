import { expect } from "./fixtures.ts";
import type { Page } from "@playwright/test";

export function display() {
  const reels = document.querySelector("#reels")!;
  const bloom = getComputedStyle(reels, "::after");
  const lamps = Array.from(reels.querySelectorAll(".cell canvas"))
    .map((cell) => getComputedStyle(cell))
    .filter((style) => style.animationName === "reelPulse");
  return {
    white: bloom.content !== "none",
    lamps: lamps.length,
    paused: lamps.filter((lamp) => lamp.animationPlayState === "paused").length,
  };
}

// The game clock determines the window for the reveal. Seek the CSS
// animations separately so each engine paints the same instants.
function samples() {
  const reels = document.querySelector("#reels")!;
  const cells = Array.from(reels.querySelectorAll<HTMLElement>(".cell"));
  return cells.flatMap((cell, index) => {
    const lamp = cell.querySelector("canvas");
    const pulse = lamp
      ?.getAnimations()
      .find(
        (a) => a instanceof CSSAnimation && a.animationName === "reelPulse",
      );
    if (!pulse || !lamp) return [];
    pulse.pause();
    const levels = [0, 1, 2, 3, 4, 5, 87, 88, 89].map((step) => {
      pulse.currentTime = (step * 1000) / 36;
      return Number(getComputedStyle(lamp).opacity);
    });
    return [
      {
        index,
        symbol: cell.dataset.symbol,
        period: pulse.effect!.getTiming().duration,
        levels,
        background: getComputedStyle(cell).backgroundImage,
      },
    ];
  });
}
export async function checkPulse(
  page: Page,
  symbol: string,
  indices: number[],
) {
  const lit = await page.evaluate(samples);
  expect(lit.map((c) => c.index)).toEqual(indices);
  for (const cell of lit) {
    expect(cell.symbol).toBe(symbol);
    expect(cell.period).toBeCloseTo(1000 / 12, 2);
    expect(cell.background).toBe("none");
    expect(cell.levels).toEqual(
      Array.from({ length: 9 }, (_, i) =>
        i % 3 === Math.floor(cell.index / 4) ? 1 : 0.1,
      ),
    );
  }
}
export async function visibility(page: Page, hidden: boolean) {
  await page.evaluate((value) => {
    Object.defineProperty(document, "hidden", { configurable: true, value });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
}
