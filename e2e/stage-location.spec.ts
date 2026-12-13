import type { Page } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import { expect, test } from "./fixtures.ts";

const cut = '.scene-cut[data-cut="place"]';
const lever = (page: Page) => page.keyboard.press("Space");

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0.99;
  });
  const epoch = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: epoch });
  await page.clock.pauseAt(epoch + 60000);
  await page.goto("/");
});

async function move(page: Page, game: number) {
  const s = initial();
  s.since = game - 1;
  // Place a regular dialogue on the first lever at the new venue.
  s.games = Math.ceil(game / 4) * 4 - 1;
  await page.evaluate((state) => {
    localStorage.setItem(
      "melslot.v1",
      JSON.stringify({ s: state, levels: {}, sound: false }),
    );
  }, s);
  await page.reload();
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

for (const [game, title, width] of [
  [10, "ゲームセンター", 320],
  [45, "ふたりの選曲", 390],
  [90, "最終フレーズ", 430],
  // 101 now opens the park. The next ordinary return home occurs at 201.
  [200, "放課後", 1280],
] as const) {
  test(
    title + "の表示は中央から左上へ移動し、台詞・顔・G数と交差しない",
    async ({ page }) => {
      await page.setViewportSize({ width, height: width === 320 ? 568 : 900 });
      await move(page, game);
      await expect(
        page.locator(".lcd").getByText(title, { exact: true }),
      ).toHaveCount(1);
      const frames = await trace(page);
      const centre = frames[10];
      expect(centre.x).toBeCloseTo(0.5, 2);
      if (game === 45 || game === 90) {
        expect(centre.y).toBeGreaterThan(0.67);
        expect(centre.y).toBeLessThan(0.69);
        // The smiles occupy the centre up to 62% of the painted height.
        // No visible frame may cross an eye on its way to the upper left.
        for (const frame of frames) {
          if (frame.opacity === 0) continue;
          expect(frame.top > 0.62 || frame.bottom < 0.16).toBe(true);
          expect(frame.gap).toBeGreaterThan(0.007);
        }
      } else {
        expect(centre.y).toBeGreaterThan(0.56);
        expect(centre.y).toBeLessThan(0.61);
      }
      expect(centre.opacity).toBe(1);
      expect(frames.every((f) => f.clear)).toBe(true);
      const end = frames[20];
      expect(centre.width).toBeGreaterThan(end.width * 1.4);
      expect(frames[17].x).toBeGreaterThan(end.x);
      expect(frames[17].x).toBeLessThan(centre.x);
      expect(frames[17].y).toBeGreaterThan(end.y);
      expect(frames[17].y).toBeLessThan(centre.y);
      expect(Math.abs(end.left)).toBeLessThan(1);
      expect(end.top).toBeLessThan(0.04);
      await page.clock.fastForward(1300);
      await expect(page.locator(cut)).toHaveCount(0);
      await expect(page.locator("#stage")).toHaveCSS("transform", "none");
      await expect(page.locator(".spinning")).toHaveCount(3);
    },
  );
}

test("最初の停止・再読込・途中での動き抑制でも場所名は左上に一つだけ", async ({
  page,
}) => {
  for (const action of ["stop", "reload", "reduce"]) {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await move(page, 10);
    await expect(page.locator(cut)).toHaveCount(1);
    if (action === "stop") await page.keyboard.press("1");
    if (action === "reload") await page.reload();
    if (action === "reduce")
      await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(page.locator(cut)).toHaveCount(0);
    await expect(page.locator("#stage")).toHaveCSS("transform", "none");
    await expect(
      page.locator(".lcd").getByText("ゲームセンター", { exact: true }),
    ).toHaveCount(1);
    await expect(page.locator(".spinning")).toHaveCount(
      action === "stop" ? 2 : 3,
    );
  }
});
