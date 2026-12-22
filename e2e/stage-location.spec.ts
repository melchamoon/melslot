import { dailyLocations, type DailyPlace } from "../src/daily-stage.ts";
import type { Page } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import { expect, test } from "./fixtures.ts";
import { fixTalks } from "./talks.ts";

const cut = '.scene-cut[data-cut="place"]';
const lever = (page: Page) => page.keyboard.press("Space");

test.beforeEach(async ({ page }) => {
  // Nobody speaks before the move. Someone always does at the new venue.
  await fixTalks(page, [0.99, 0]);
  await page.addInitScript(() => {
    Math.random = () => 0.99;
  });
  const epoch = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: epoch });
  await page.clock.pauseAt(epoch + 60000);
  await page.goto("/");
});

async function move(page: Page, target: DailyPlace) {
  const previous = target === "night" ? "arcade" : "night";
  const choices = Object.keys(dailyLocations).filter(
    (place) => place !== previous,
  );
  const roll = (choices.indexOf(target) + 0.5) / choices.length;
  const s = initial({ place: previous, remaining: 1, pending: false });
  s.since = 3;
  // Place a regular dialogue on the first lever at the new venue.
  s.games = 3;
  await page.evaluate((state) => {
    window.testSave.setItem(
      "melslot.v3",
      JSON.stringify({ s: state, levels: {}, sound: false }),
    );
  }, s);
  await page.reload();
  await page.evaluate((value) => {
    const random = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = (values) => {
      if (values instanceof Uint32Array && values.length === 2) {
        values[0] = Math.floor(value * 2 ** 32);
        values[1] = 2 ** 31;
        return values;
      }
      return random(values);
    };
  }, roll);
  await lever(page);
  for (const key of "123") await page.keyboard.press(key);
  await expect(page.locator(cut)).toHaveCount(0);
  await lever(page);
  await expect(page.locator(".lyric [data-speaker] span")).toBeVisible();
  await expect(page.locator(cut)).not.toHaveAttribute("data-waiting", "");
}

async function trace(page: Page) {
  return page.locator("#stage").evaluate((stage) => {
    const lcd = stage.parentElement!;
    const screen = lcd.getBoundingClientRect();
    const obstacles = [".lyric", ".lyric [data-speaker] span", "#count"].map(
      (selector) => lcd.querySelector(selector)!.getBoundingClientRect(),
    );
    const motion = stage.getAnimations()[0];
    motion.pause();
    const duration = Number(motion.effect!.getComputedTiming().duration);
    return Array.from({ length: 21 }, (_, i) => {
      motion.currentTime = (duration * i) / 20;
      const box = stage.getBoundingClientRect();
      return {
        x: (box.left + box.width / 2 - screen.left) / screen.width,
        y: (box.top + box.height / 2 - screen.top) / screen.height,
        left: box.left - screen.left,
        top: (box.top - screen.top) / screen.height,
        width: box.width,
        gap: (obstacles[0].top - box.bottom) / screen.width,
        bottom: (box.bottom - screen.top) / screen.height,
        opacity: Number(getComputedStyle(stage).opacity),
        clear: obstacles.every(
          (other) =>
            box.bottom < other.top ||
            box.top > other.bottom ||
            box.right < other.left ||
            box.left > other.right,
        ),
      };
    });
  });
}

for (const [place, width] of [
  ["arcade", 320],
  ["duo", 390],
  ["walk", 430],
  ["night", 1280],
  ["diner", 390],
  ["instruments", 390],
  ["records", 390],
  ["store", 390],
  ["river", 390],
  ["outing", 390],
] as const) {
  const title = dailyLocations[place];
  test(
    title + "の表示は左上でフェードし、台詞・顔・G数と交差しない",
    async ({ page }) => {
      await page.setViewportSize({ width, height: width === 320 ? 568 : 900 });
      await move(page, place);
      await expect(
        page.locator(".lcd").getByText(title, { exact: true }),
      ).toHaveCount(1);
      const frames = await trace(page);
      const first = frames[0];
      const end = frames[20];
      expect(first.opacity).toBe(0);
      expect(end.opacity).toBe(1);
      expect(frames.every((frame) => frame.clear)).toBe(true);
      for (const frame of frames) {
        expect(Math.abs(frame.left)).toBeLessThan(1);
        expect(frame.top).toBeLessThan(0.04);
        expect(frame.width).toBeCloseTo(end.width, 2);
      }
      await page.clock.fastForward(1300);
      await expect(page.locator(cut)).toHaveCount(0);
      await expect(page.locator("#stage")).toHaveCSS("transform", "none");
      await expect(page.locator(".spinning")).toHaveCount(3);
    },
  );
}

test("最初の停止・再読込でも場所名は左上に一つだけ", async ({ page }) => {
  for (const action of ["stop", "reload"]) {
    await move(page, "arcade");
    await expect(page.locator(cut)).toHaveCount(1);
    if (action === "stop") await page.keyboard.press("1");
    if (action === "reload") await page.reload();
    await expect(page.locator("#stage")).toHaveCSS("transform", "none");
    await expect(
      page.locator(".lcd").getByText("ゲームセンター", { exact: true }),
    ).toHaveCount(1);
    await expect(page.locator(".spinning")).toHaveCount(
      action === "stop" ? 2 : 3,
    );
  }
});
