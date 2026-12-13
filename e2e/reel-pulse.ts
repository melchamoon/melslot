import type { Page } from "@playwright/test";

export function display() {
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
export function samples() {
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
export async function visibility(page: Page, hidden: boolean) {
  await page.evaluate((value) => {
    Object.defineProperty(document, "hidden", { configurable: true, value });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
}
