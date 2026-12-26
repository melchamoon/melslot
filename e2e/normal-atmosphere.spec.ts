import { afterSkillIntro } from "./save.ts";
import type { Page } from "@playwright/test";
import type { DailyPlace } from "../src/daily-stage.ts";
import { initial } from "../src/engine/game.ts";
import { forceNext, openDebug } from "./debug.ts";
import { expect, test } from "./fixtures.ts";

const air = "#backdrop > .normal-atmosphere";
async function load(
  page: Page,
  since: number,
  boost = 0,
  place: DailyPlace = since === 9 ? "night" : "arcade",
) {
  const s = {
    ...initial({ place, remaining: since === 9 ? 1 : 40, pending: false }),
    since,
    skills: afterSkillIntro(),
    games: 1000 + since,
    at: 1,
    boost,
    boostView: boost ? "stage" : "",
  };
  await page.evaluate(
    (state) =>
      window.testSave.setItem(
        "melslot.v3",
        JSON.stringify({ s: state, sound: false, levels: {} }),
      ),
    s,
  );
  await page.reload();
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.goto("/");
});

test("窓・明かり・ホタルなどがある9地点で固有の動きがカメラに追随し、狭い画面でも人物の前を通らない", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  for (const [place, since, detail, minX, maxX] of [
    ["arcade", 18, "prize-glass", 0.09, 0.15],
    ["duo", 60, "bedroom-light", 0.08, 0.19],
    ["walk", 92, "walk-cloud", 0.08, 0.25],
    ["diner", 92, "diner-glow", 0.85, 0.95],
    ["instruments", 92, "instrument-glow", 0.08, 0.16],
    ["records", 92, "record-glow", 0.77, 0.86],
    ["store", 92, "store-glow", 0.12, 0.2],
    ["training-room", 157, "window-dust", 0.1, 0.4],
    ["night-park", 100, "park-firefly", 0.05, 0.2],
  ] as const) {
    await load(
      page,
      since,
      place === "training-room" ? 16 : 0,
      place === "training-room" || place === "night-park" ? "arcade" : place,
    );
    if (place === "night-park") await page.click("#lowerPanel");
    const view = page.locator(air);
    await expect(view).toHaveAttribute("data-place", place);
    await expect(view).toHaveAttribute("aria-hidden", "true");
    await expect(view).toHaveCSS("pointer-events", "none");
    await expect(view.locator("." + detail)).toHaveCount(1);
    const samples = await view.evaluate((plane, name) => {
      const desk = plane.parentElement!.getBoundingClientRect();
      const nodes = Array.from(plane.children);
      const tracks = nodes.map((node) => node.getAnimations()[0]);
      const measurements = tracks.map(() => new Set<string>());
      const positions: number[] = [];
      for (const track of tracks) track.pause();
      // Inspect a full cycle without waiting on the monitor refresh rate.
      for (let step = 0; step < 16; step++) {
        for (const track of tracks) {
          const timing = track.effect!.getComputedTiming();
          track.currentTime =
            (timing.delay ?? 0) + Number(timing.duration) * (1 + step / 16);
        }
        nodes.forEach((node, index) => {
          const style = getComputedStyle(node);
          measurements[index].add(style.transform + "/" + style.opacity);
          if (node.classList.contains(name) && Number(style.opacity) > 0.05) {
            const box = node.getBoundingClientRect();
            positions.push((box.left + box.width / 2 - desk.left) / desk.width);
          }
        });
      }
      const rect = plane.getBoundingClientRect();
      return {
        coFramed:
          Math.abs(rect.width - desk.width) +
            Math.abs(rect.height - desk.height) <
          1,
        still: nodes
          .filter((_, i) => measurements[i].size < 2)
          .map((node) => node.className),
        positions,
      };
    }, detail);
    expect(samples.coFramed).toBe(true);
    expect(samples.still).toEqual([]);
    expect(samples.positions.length).toBeGreaterThan(0);
    expect(Math.min(...samples.positions)).toBeGreaterThanOrEqual(minX);
    expect(Math.max(...samples.positions)).toBeLessThanOrEqual(maxX);
  }
});

test("ゲームセンターへページをめくり、ケースと筐体の明かりを停止後も保つ", async ({
  page,
}) => {
  const now = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  await load(page, 9);
  await page.keyboard.press("Space");
  for (const key of "123") await page.keyboard.press(key);
  await expect(page.locator("#stage")).toHaveText("放課後");
  await page.keyboard.press("Space");
  const wipe = page.locator('.scene-cut[data-wipe="page"] .stage-wipe');
  await expect(wipe).toHaveCount(1);
  const arrival = await wipe.evaluate(
    (layer) => getComputedStyle(layer, "::before").animationName,
  );
  expect(arrival).toBe("page-fold, fold-width");
  const room = page.locator(air + '[data-place="arcade"]');
  const checkLights = async () => {
    await expect(room.locator(":scope > div")).toHaveCount(2);
    for (const light of [".prize-glass", ".game-screen-glow"]) {
      await expect(room.locator(light)).toHaveCSS(
        "animation-name",
        "daily-reflection",
      );
    }
    await expect(page.locator("#backdrop")).toHaveCSS(
      "animation-name",
      "daily-sweep, daily-sway",
    );
  };
  await checkLights();
  await page.keyboard.press("2");
  await page.clock.fastForward(150);
  await expect(wipe).toHaveCount(0);
  await checkLights();
});

test("小役・ハズレ・途中停止でも筐体の明かりを作り直さず、メニュー・映像の裏で止めて続きに戻す", async ({
  page,
}) => {
  await load(page, 18);
  const glow = page.locator(air + " .game-screen-glow");
  const cycle = await glow.evaluateHandle((node) => node.getAnimations()[0]);
  const continuous = async () => {
    expect(
      await glow.evaluate(
        (node, saved) => node.getAnimations().includes(saved),
        cycle,
      ),
    ).toBe(true);
  };
  for (const flag of ["miss", "bell", "replay"]) {
    await forceNext(page, flag);
    await page.click("#lowerPanel");
    await expect(page.locator(".spinning")).toHaveCount(3);
    await continuous();
    for (const key of "231") {
      await page.keyboard.press(key);
      await continuous();
    }
  }
  await page.click("#menu");
  await expect(glow).toHaveCSS("animation-play-state", "paused");
  await page.click("#ok");
  await expect(glow).toHaveCSS("animation-play-state", "running");
  await openDebug(page, "films");
  await page.click('[data-preview="live"]');
  await expect(glow).toHaveCSS("animation-play-state", "paused");
  await page.click(".lcd > video");
  await expect(glow).toHaveCSS("animation-play-state", "running");
  await continuous();
});

test("公園で途中停止から復元。練習の背景に移ったら直前の装飾を残さない", async ({
  page,
}) => {
  await load(page, 100);
  await page.click("#lowerPanel");
  await expect(page.locator(air)).toHaveAttribute("data-place", "night-park");
  await page.keyboard.press("1");
  await page.reload();
  await expect(page.locator(".spinning")).toHaveCount(2);
  await expect(page.locator(air)).toHaveCount(1);
  await expect(page.locator(air)).toHaveAttribute("data-place", "night-park");
  await page.keyboard.press("2");
  await page.keyboard.press("3");
  await load(page, 18);
  await forceNext(page, "practice8");
  await page.click("#lowerPanel");
  for (const key of "123") await page.keyboard.press(key);
  await expect(page.locator(air)).toHaveAttribute("data-place", "arcade");
  await page.click("#lowerPanel");
  await expect(page.locator("main")).toHaveAttribute("data-zone", "chance");
  await expect(page.locator(air)).toHaveCount(0);
});
