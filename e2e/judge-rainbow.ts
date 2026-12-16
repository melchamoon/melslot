import type { Page } from "@playwright/test";
import { expect } from "./fixtures.ts";
import { lightSpan } from "./reveal-times.ts";

type State = "wave" | "off" | "moving" | "paused" | "still";

// Read the painted surfaces on the cabinet itself. The two vent lights
// next to the reels belong to the preceding reverse spin, not this cue.
function cabinet() {
  const glass = document.querySelector(".cabinet-glass")!;
  const lcd = document.querySelector(".lcd")!.getBoundingClientRect();
  const halo = document.querySelector<HTMLElement>("#judgeView > .judge-halo")!;
  const frame = halo.getBoundingClientRect();
  const border = getComputedStyle(halo, "::before");
  const sides = [...glass.querySelectorAll(":scope > i")];
  const layers = [...sides.map((el) => getComputedStyle(el)), border];
  const spectrum = (style: CSSStyleDeclaration) => {
    const colors = style.backgroundImage.match(/rgba?\([^)]+\)/g) ?? [];
    // Tinted chrome and white highlights alone are not a rainbow.
    const saturated = colors
      .map((color) => color.match(/[\d.]+/g)!.map(Number))
      .filter(
        ([r, g, b, a]) =>
          a !== 0 && Math.max(r, g, b) - Math.min(r, g, b) >= 65,
      );
    return (
      new Set(saturated.map((rgb) => rgb.slice(0, 3).join(","))).size >= 6 &&
      [0, 1, 2].every((i) =>
        saturated.some((rgb) => rgb[i] === Math.max(...rgb.slice(0, 3))),
      )
    );
  };
  return {
    sides: sides.map((node, i) => {
      const box = node.getBoundingClientRect();
      return (
        box.width > 0 &&
        box.bottom >= lcd.bottom &&
        box.top <= lcd.top &&
        (i === 0 ? box.right <= lcd.left + 2 : box.left >= lcd.right - 2)
      );
    }),
    rim:
      halo.getClientRects().length > 0 &&
      getComputedStyle(halo).visibility === "visible",
    spans:
      frame.left <= lcd.left + 1 &&
      frame.right >= lcd.right - 1 &&
      frame.top <= lcd.top + 1 &&
      frame.bottom >= lcd.bottom - 1,
    hollow:
      border.content !== "none" &&
      parseFloat(border.paddingTop) > 0 &&
      border.maskImage.includes("gradient(") &&
      /exclude|xor/.test(
        border.maskComposite +
          border.getPropertyValue("-webkit-mask-composite"),
      ),
    pass: layers.every((style) => style.pointerEvents === "none"),
    lit: layers.map(spectrum),
    names: layers.map((style) => style.animationName),
    timing: layers.map((style) => [
      parseFloat(style.animationDuration) * 1000,
      Number(style.animationIterationCount),
    ]),
    paused: layers.map((style) => style.animationPlayState === "paused"),
    clear: layers.every(
      (style) => style.visibility === "visible" && +style.opacity > 0,
    ),
  };
}

export async function landingLights(page: Page, state: State) {
  const lights = await page.evaluate(cabinet);
  const on = state !== "off" && state !== "wave";
  const animated = state === "moving" || state === "paused";
  expect(lights.rim).toBe(on);
  expect(lights.lit).toEqual([on, on, on]);
  expect(lights.names).toEqual(
    animated
      ? ["judge-prism-rail", "judge-prism-rail", "judge-prism-frame"]
      : state === "wave"
        ? ["cabinet-wave", "cabinet-wave", "none"]
        : ["none", "none", "none"],
  );
  if (!on) return;
  expect(lights).toMatchObject({
    sides: [true, true],
    spans: true,
    hollow: true,
    pass: true,
  });
  if (!animated) {
    expect(lights.clear).toBe(true);
    return;
  }
  expect(lights.timing).toEqual(Array(3).fill([lightSpan, 1]));
  expect(lights.paused).toEqual(Array(3).fill(state === "paused"));
}

// Playwright's fake clock advances the game, not native CSS time. Seek
// the three real tracks independently of timers immediately before reload.
export async function checkPass(page: Page) {
  const frames = await page.evaluate((span) => {
    const tracks = document
      .querySelector("main")!
      .getAnimations({ subtree: true })
      .filter(
        (a) =>
          a instanceof CSSAnimation &&
          a.animationName.startsWith("judge-prism-"),
      );
    if (tracks.length !== 3)
      throw new Error("青7の両ランプと枠が同期していません");
    for (const track of tracks) track.pause();
    return [0, 0.5, 0.9, 0.95].map((fraction) => {
      for (const track of tracks) track.currentTime = span * fraction;
      const surfaces = [...document.querySelectorAll(".cabinet-glass > i")].map(
        (node) => getComputedStyle(node),
      );
      surfaces.push(
        getComputedStyle(document.querySelector(".judge-halo")!, "::before"),
      );
      return surfaces.map((style) => ({
        position: style.backgroundPosition,
        opacity: Number(style.opacity),
      }));
    });
  }, lightSpan);
  const [start, middle, crest, fade] = frames;
  for (const [i, lamp] of start.entries()) {
    expect(middle[i].position).not.toEqual(lamp.position);
    expect(lamp.opacity).toBeCloseTo(1, 2);
    expect(crest[i].opacity).toBeCloseTo(1, 2);
    expect(fade[i].opacity).toBeCloseTo(0.5, 2);
  }
}
