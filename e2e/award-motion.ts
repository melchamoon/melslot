import type { Locator, Page } from "@playwright/test";
import { expect } from "./fixtures.ts";

export async function expectAwardGlyphHeight(
  glyphs: Locator,
  count: number,
  width: number,
) {
  await expect(glyphs).toHaveCount(count);
  const ratios = await glyphs.evaluateAll((images) =>
    images.map((image) => {
      const lcdWidth = image.closest(".lcd")!.getBoundingClientRect().width;
      return parseFloat(getComputedStyle(image).height) / lcdWidth;
    }),
  );
  for (const ratio of ratios)
    expect(ratio).toBeCloseTo((width / Math.max(3, count)) * 1.25, 3);
}

export async function expectAwardWidth(digits: Locator, ratio: number) {
  const difference = await digits.evaluate((el, proportion) => {
    const lcdWidth = el.closest(".lcd")!.getBoundingClientRect().width;
    return Math.abs(
      parseFloat(getComputedStyle(el).width) - lcdWidth * proportion,
    );
  }, ratio);
  expect(difference).toBeLessThan(0.1);
}

// The grow and pulse targets in src/styles/sky-award.css, without the flight.
const awardMotion = `:is(
  #judgeView[data-sky][data-motion]:is([data-sky-award="intro"], [data-sky-award="reveal"]) .judge-add,
  #judgeView[data-sky][data-motion][data-step="result"] .judge-value,
  #driveScore[data-motion]:is([data-phase="finish"], [data-sky-award="intro"], [data-sky-award="reveal"]) .drive-figure
)`;

// CSS animations run on real time even with page.clock paused. The grow
// lasts 500ms and has no fill, so it leaves getAnimations() before slow
// steps reach expectAwardMotion. WebKit also reads a running animation at
// the live timeline after a seek. Call this before the award appears, and
// again after a reload.
export async function holdAwardMotion(page: Page) {
  await page.addStyleTag({
    content: awardMotion + " { animation-play-state: paused !important; }",
  });
}

export async function expectAwardMotion(digits: Locator, ratio: number) {
  await expect(digits).toHaveCSS("animation-name", "sky-grow, sky-pulse");
  const held = await digits.evaluate((el) =>
    el
      .getAnimations()
      .map((track) => [
        track instanceof CSSAnimation ? track.animationName : track.id,
        track.playState,
      ]),
  );
  // Without holdAwardMotion the grow may already be gone or keep moving.
  expect(held).toEqual([
    ["sky-grow", "paused"],
    ["sky-pulse", "paused"],
  ]);
  const stages = await digits.evaluate((el) => {
    const [grow, pulse] = el.getAnimations();
    const times = [grow, pulse].map((track) => track.currentTime);
    const timing = [grow, pulse].map((track) => {
      const { delay, duration, iterations } = track.effect!.getComputedTiming();
      return { delay, duration, iterations };
    });
    const matrix = () => new DOMMatrixReadOnly(getComputedStyle(el).transform);
    pulse.currentTime = 0;
    grow.currentTime = 0;
    const firstScale = matrix().a;
    grow.currentTime = 12.5;
    const quarterTurn = matrix().b > 0 && Math.abs(matrix().a) < 0.001;
    grow.currentTime = 50;
    const fullTurn = matrix().a > 0 && Math.abs(matrix().b) < 0.001;
    grow.currentTime = 500;
    pulse.currentTime = 500;
    const pulseLow = matrix().a;
    pulse.currentTime = 530;
    const pulseHigh = matrix().a;
    pulse.currentTime = 560;
    const secondPulseLow = matrix().a;
    [grow.currentTime, pulse.currentTime] = times;
    return {
      timing,
      firstScale,
      quarterTurn,
      fullTurn,
      pulseLow,
      pulseHigh,
      secondPulseLow,
    };
  });
  expect(stages).toEqual({
    timing: [
      { delay: 0, duration: 500, iterations: 1 },
      { delay: 500, duration: 60, iterations: 14 },
    ],
    firstScale: 0.25,
    quarterTurn: true,
    fullTurn: true,
    pulseLow: 1,
    pulseHigh: 1.5,
    secondPulseLow: 1,
  });
  await expectAwardWidth(digits, ratio);
}

export async function expectNoAwardFlash(container: Locator) {
  expect(
    await container.evaluate((el) => {
      const { content, animationName } = getComputedStyle(el, "::before");
      return [content, animationName];
    }),
  ).toEqual(["none", "none"]);
}

export async function expectAwardPlus(award: Locator) {
  const plusLayout = await award.evaluate((el) => {
    for (const animation of el.getAnimations()) animation.finish();
    const lcd = el.closest(".lcd")!.getBoundingClientRect();
    const plus = el.querySelector<HTMLImageElement>(".drive-plus img")!;
    const digits = el.querySelectorAll<HTMLImageElement>(
      ".drive-glyphs > span:not(.drive-plus) img",
    );
    const plusBounds = plus.getBoundingClientRect();
    const first = digits[0].getBoundingClientRect();
    const last = digits[digits.length - 1].getBoundingClientRect();
    return {
      heightRatio: plusBounds.height / first.height,
      sourceHeight: plus.naturalHeight === digits[0].naturalHeight,
      aspectRatio:
        plusBounds.width /
        plusBounds.height /
        (plus.naturalWidth / plus.naturalHeight),
      fits: plusBounds.left >= lcd.left && last.right <= lcd.right,
    };
  });
  expect(plusLayout.heightRatio).toBeCloseTo(0.7, 2);
  expect(plusLayout.aspectRatio).toBeCloseTo(1, 2);
  expect(plusLayout.fits).toBe(true);
  expect(plusLayout.sourceHeight).toBe(true);
}
