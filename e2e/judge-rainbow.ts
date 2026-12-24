import type { Page } from "@playwright/test";
import { expect } from "./fixtures.ts";
import { lightSpan } from "./reveal-times.ts";

// "charge" is the reverse spin, in which only the ring has the rainbow.
type State = "wave" | "charge" | "moving" | "paused";

// Read the painted surfaces: the six lamps, then the rim around the screen.
function cabinet() {
  const lcd = document.querySelector(".lcd")!.getBoundingClientRect();
  const halo = document.querySelector<HTMLElement>("#judgeView > .judge-halo")!;
  const frame = halo.getBoundingClientRect();
  const border = getComputedStyle(halo, "::before");
  const lamps = [...document.querySelectorAll(".housing > i")];
  const layers = [
    ...lamps.map((lamp) => getComputedStyle(lamp, "::before")),
    border,
  ];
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
    pass: [halo, document.querySelector(".housing")!].every(
      (node) => getComputedStyle(node).pointerEvents === "none",
    ),
    lit: layers.map(spectrum),
    names: layers.map((style) => style.animationName),
    // The last track of each surface lasts as long as the landing.
    timing: layers.map((style) => [
      parseFloat(style.animationDuration.split(", ").at(-1)!) * 1000,
      Number(style.animationIterationCount.split(", ").at(-1)),
    ]),
    paused: layers.map((style) =>
      style.animationPlayState.split(", ").every((play) => play === "paused"),
    ),
  };
}

export async function landingLights(page: Page, state: State) {
  const lights = await page.evaluate(cabinet);
  const on = state === "moving" || state === "paused";
  expect(lights.rim).toBe(on);
  expect(lights.lit).toEqual(
    Array.from({ length: 7 }, (_, i) => on || (state === "charge" && i === 4)),
  );
  const ring = state === "charge" ? "lamp-race" : "lamp-spin";
  const bands = [...Array(4).fill("lamp-wave"), ring, "lamp-spin"];
  expect(lights.names).toEqual(
    on
      ? [...bands.map((name) => name + ", lamp-yield"), "judge-prism-frame"]
      : [...bands, "none"],
  );
  if (!on) return;
  expect(lights).toMatchObject({
    spans: true,
    hollow: true,
    pass: true,
  });
  expect(lights.timing).toEqual(Array(7).fill([lightSpan, 1]));
  expect(lights.paused).toEqual(Array(7).fill(state === "paused"));
}

// Playwright's fake clock advances the game, not native CSS time. Seek
// the real tracks independently of timers immediately before reload.
export async function checkPass(page: Page) {
  const frames = await page.evaluate((span) => {
    const tracks = document
      .querySelector("main")!
      .getAnimations({ subtree: true })
      .filter(
        (a) =>
          a instanceof CSSAnimation &&
          /^(judge-prism-frame|lamp-(yield|wave|spin))$/.test(a.animationName),
      );
    if (tracks.length !== 13)
      throw new Error("青7の筐体のランプと枠が同期していません");
    for (const track of tracks) track.pause();
    return [0, 0.5, 0.9, 0.95].map((fraction) => {
      for (const track of tracks) track.currentTime = span * fraction;
      const surfaces = [...document.querySelectorAll(".housing > i")].map(
        (node) => getComputedStyle(node, "::before"),
      );
      surfaces.push(
        getComputedStyle(document.querySelector(".judge-halo")!, "::before"),
      );
      return surfaces.map((style) => ({
        position: [style.backgroundPosition, style.transform, style.rotate],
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
