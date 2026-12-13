import type { Page } from "@playwright/test";
import {
  bonusLanding,
  bonusUnlock,
  flowerLanding,
  plateEnd,
  lightSpan,
  releaseSpan,
} from "./reveal-times.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import { test, expect } from "./fixtures.ts";

async function prepare(
  page: Page,
  flag: "cz" | "bonus" | "hold",
  mode: "all" | "major" = "all",
) {
  const now = Date.UTC(2026, 1, 1);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  const state = initial();
  state.moviesMode = mode;
  expect(start(state, flag, () => 0.92)).toBe(true);
  for (const i of [0, 1, 2]) expect(stop(state, i)).toBe(true);
  if (flag === "hold") expect(state.hold?.story).toBeTruthy();
  else expect(state.verdict?.won).toBe(true);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript((s) => {
    if (!localStorage.getItem("melslot.v1"))
      localStorage.setItem(
        "melslot.v1",
        JSON.stringify({ s, sound: false, levels: {} }),
      );
    Math.random = () => 0.94;
  }, state);
  await page.goto("/");
  if (flag === "hold") await expect(page.locator("#stStory")).toBeHidden();
  else await expect(page.locator("#suspense")).toBeVisible();
}

function probe(action: "observe" | "rest") {
  const main = document.querySelector("main")!;
  const panel = document.querySelector<HTMLButtonElement>("#lowerPanel")!;
  if (action !== "rest") {
    // Synchronous inspection prevents a guide that first appears on
    // flower alignment instead of the lever from passing this check.
    panel.click();
    if (!main.querySelector(".frame[data-reveal=align]"))
      throw new Error("逆回転の初期状態ではありません");
  }
  const plate = main.querySelector(".lcd > .light-guide");
  const rail = (side: string) => {
    const style = getComputedStyle(main, side);
    return {
      shape: [style.clipPath, style.top, style.width, style.left, style.right],
      paint: style.backgroundImage,
      name: style.animationName,
      interval: parseFloat(style.animationDuration),
      count: Number(style.animationIterationCount),
    };
  };
  const core = plate
    ?.querySelector<HTMLCanvasElement>(".guide-core")
    ?.getContext("2d");
  // Integrate alpha through the original 960px path at the left jaw.
  // A 1.75px bevel at ~45 degrees yields about 2.5 pixels of white.
  const pixels = core?.getImageData(333, 316, 53, 1).data;
  let width = 0;
  if (pixels)
    for (let i = 3; i < pixels.length; i += 4) width += pixels[i] / 255;
  const trace = plate?.querySelector(".guide-current");
  const snapshot = {
    visible:
      !!plate?.getClientRects().length &&
      getComputedStyle(plate).visibility === "visible",
    rails: [rail("::before"), rail("::after")],
    tone: plate?.getAttribute("data-tone"),
    rim: plate && getComputedStyle(plate, "::before").animationName,
    streak: trace && getComputedStyle(trace).animationName,
    white: width,
    landed: main.querySelectorAll('.frame[data-reveal="session"] .hit-lit')
      .length,
  };
  return snapshot;
}

function filament() {
  const plate = document.querySelector(".light-guide")!;
  const wire = plate.querySelector(".guide-core")!;
  const pulse = wire
    .getAnimations()
    .find(
      (a) => a instanceof CSSAnimation && a.animationName === "guide-filament",
    );
  if (!pulse) return null;
  const timing = pulse.effect!.getTiming();
  // Seek only the white strokes. Neither the panel nor the glass pulses.
  const prior = pulse.currentTime;
  const opacity = [0, 50, 100, 1050, 1100].map((t) => {
    pulse.currentTime = t;
    return Number(getComputedStyle(wire).opacity);
  });
  pulse.currentTime = prior;
  return {
    duration: timing.duration,
    count: timing.iterations,
    opacity,
    layers: plate
      .getAnimations({ subtree: true })
      .filter(
        (a) =>
          a instanceof CSSAnimation && a.animationName === "guide-filament",
      ).length,
  };
}

function saved(page: Page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem("melslot.v1")!).s);
}
async function tryControls(page: Page) {
  // Playwright clicks normally wait for disabled buttons to be enabled.
  // Raw clicks exercise the capture guard before that unlock.
  for (const key of ["Space", "Enter", "1", "2", "3", "Escape"]) {
    await page.keyboard.press(key);
  }
  await page.evaluate(() => {
    for (const button of document.querySelectorAll<HTMLElement>(
      "#lever, #lowerPanel, #menu, #data, #attack, .lcd, .stops button, .reel, #debugToggle, #auto",
    )) {
      button.dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }),
      );
    }
  });
  for (const id of ["#lowerPanel", "#lever"]) {
    await expect(page.locator(id)).toBeDisabled();
    await expect(page.locator(id)).toHaveAttribute("data-action", "wait");
    await expect(page.locator(id)).toHaveAccessibleName(/演出中/);
  }
  await expect(page.locator("#menu")).toBeDisabled();
  await expect(page.locator("#data")).toBeDisabled();
  await expect(page.locator("#debugToggle")).toBeDisabled();
  await expect(page.locator("#debugPanel")).toHaveAttribute("inert");
  await expect(page.locator("#auto")).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator(".stops button:disabled")).toHaveCount(3);
  await expect(page.locator("#panel")).toBeHidden();
  await expect(page.locator(".spinning")).toHaveCount(0);
  await expect(
    page.locator("#awardArt:visible,#failure:visible,#suspense:visible"),
  ).toHaveCount(0);
}
async function visibility(page: Page, hidden: boolean) {
  await page.evaluate((value) => {
    Object.defineProperty(document, "hidden", { configurable: true, value });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
}
for (const [key, tone, width] of [
  ["cz", "cyan", 320],
  ["bonus", "rainbow", 430],
  ["hold", "silver", 390],
] as const) {
  test(
    tone +
      "の導光板と両ランプが逆回転と同時に点灯。連打や押し続けでもリール点灯完了まで停止しない",
    async ({ page }) => {
      await page.setViewportSize({ width, height: width === 320 ? 568 : 932 });
      await prepare(page, key);
      const original = await page.evaluate(probe, "rest" as const);
      const hit = await page.evaluate(probe, "observe" as const);
      const accepted = await saved(page);
      const plate = await page.locator(".light-guide").elementHandle();
      expect(accepted.spin.stopped).toEqual([]);
      await tryControls(page);
      expect(hit).toMatchObject({
        visible: true,
        tone,
        rim: "rim-chase",
        streak: "guide-trace",
        landed: 0,
      });
      const line = await page.evaluate(filament);
      expect(line).toMatchObject({ duration: 100, count: 30, layers: 1 });
      // WebKit can interpolate ~0.000061 short of an exact keyframe.
      for (const [i, value] of [1, 0.92, 1, 0.92, 1].entries())
        expect(line?.opacity[i]).toBeCloseTo(value, 3);
      expect(hit.white).toBeGreaterThan(1.4);
      expect(hit.white).toBeLessThan(3.5);
      for (const [i, rail] of hit.rails.entries()) {
        expect(rail.shape).toEqual(original.rails[i].shape);
        expect(rail.paint).not.toEqual(original.rails[i].paint);
        expect(rail.name).toBe("lamp-chase");
        expect(rail.interval).toBeGreaterThanOrEqual(0.5);
        expect(rail.interval * rail.count).toBeCloseTo(3, 2);
      }
      const align = key === "bonus" ? bonusLanding : flowerLanding;
      await page.clock.runFor(align - 1);
      await expect(page.locator(".frame")).toHaveAttribute(
        "data-reveal",
        "align",
      );
      await page.clock.runFor(1);
      expect((await page.evaluate(probe, "rest" as const)).landed).toBe(3);
      await expect(page.locator(".frame")).toHaveAttribute("data-glow", tone);
      await tryControls(page);
      const sound = page.locator("#sound");
      const muted = await sound.getAttribute("aria-pressed");
      await sound.click();
      await expect(sound).toHaveAttribute(
        "aria-pressed",
        String(muted !== "true"),
      );
      await sound.click();
      await expect(sound).toHaveAttribute("aria-pressed", muted ?? "false");
      await page.clock.runFor(plateEnd - align - 1);
      const frame = page.locator(".frame");
      await expect(frame).toHaveAttribute("data-reveal", "session");
      expect(
        await plate?.evaluate(
          (el) => el === document.querySelector(".light-guide"),
        ),
      ).toBe(true);
      await tryControls(page);
      await page.clock.runFor(1);
      await expect(page.locator(".light-guide")).toHaveCount(0);
      await expect(frame).toHaveAttribute("data-reveal", "session");
      await tryControls(page);
      await page.clock.runFor(align + lightSpan - plateEnd);
      await expect(frame).toHaveAttribute("data-reveal", "release");
      await page.clock.runFor(releaseSpan - 1);
      await tryControls(page);
      expect(await saved(page)).toEqual(accepted);
      const box = await page.locator(".reel").first().boundingBox();
      if (!box) throw Error("リールの位置が取れません");
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.clock.runFor(1);
      await page.mouse.up();
      await expect(page.locator(".spinning")).toHaveCount(3);
      await expect(page.locator("#menu")).toBeEnabled();
      expect(await saved(page)).toEqual(accepted);
      expect(await page.evaluate(probe, "rest" as const)).toEqual(original);
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await expect(page.locator(".spinning")).toHaveCount(2);
      expect((await saved(page)).spin.stopped).toEqual([0]);
      for (const digit of "23") await page.keyboard.press(digit);
      await page.click("#lowerPanel");
      expect((await page.evaluate(probe, "rest" as const)).rails).toEqual(
        original.rails,
      );
    },
  );
}
test("軽量時は細い本体だけを残し、動きの軽減に変更すると導光板も消える", async ({
  page,
}) => {
  await prepare(page, "bonus", "major");
  const original = await page.evaluate(probe, "rest" as const);
  const hit = await page.evaluate(probe, "observe" as const);
  expect(hit.visible).toBe(true);
  expect(hit.rails).toEqual(original.rails);
  expect(hit.streak).toBeFalsy();
  expect(await page.evaluate(filament)).toBeNull();
  expect(hit.rim).toBe("none");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator(".light-guide")).toHaveCount(0);
  await tryControls(page);
  await page.clock.runFor(bonusUnlock - 1);
  await expect(page.locator(".spinning")).toHaveCount(0);
  await page.clock.runFor(1);
  await expect(page.locator(".spinning")).toHaveCount(3);
  expect(await page.evaluate(probe, "rest" as const)).toEqual(original);
});
test("逆回転中のタブ離脱では時計も止まり、戻ってから残り時間だけ点灯する", async ({
  page,
}) => {
  await prepare(page, "cz");
  await page.click("#lowerPanel");
  const accepted = await saved(page);
  const frame = page.locator(".frame");
  const beforePause = 680;
  await page.clock.runFor(beforePause);
  await visibility(page, true);
  await expect(frame).toHaveAttribute("data-reveal-paused");
  await page.clock.runFor(5000);
  await expect(frame).toHaveAttribute("data-reveal", "align");
  await visibility(page, false);
  await page.clock.runFor(flowerLanding - beforePause - 1);
  await expect(frame).toHaveAttribute("data-reveal", "align");
  await page.clock.runFor(1);
  await expect(frame).toHaveAttribute("data-reveal", "session");
  await page.clock.runFor(plateEnd - flowerLanding - 1);
  await expect(page.locator(".light-guide")).toHaveCount(1);
  await page.clock.runFor(1);
  await expect(page.locator(".light-guide")).toHaveCount(0);
  await visibility(page, true);
  await page.clock.runFor(5000);
  await visibility(page, false);
  await page.clock.runFor(flowerLanding + lightSpan - plateEnd - 1);
  await expect(frame).toHaveAttribute("data-reveal", "session");
  await page.clock.runFor(releaseSpan);
  await expect(frame).toHaveAttribute("data-reveal", "release");
  await page.clock.runFor(1);
  await expect(page.locator(".spinning")).toHaveCount(3);
  expect(await saved(page)).toEqual(accepted);
});
