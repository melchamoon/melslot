import type { Page } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import { forceNext, openDebug } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { fixTalks } from "./talks.ts";

const pictures = {
  duo: ["daily-mel-room", "daily-mel-room-2"],
  river: ["daily-river", "daily-river-2"],
  "training-room": ["training-room", "training-room-2"],
} as const;
const saved = (page: Page): Promise<GameState> =>
  page.evaluate(() => JSON.parse(window.testSave.getItem("melslot.v3")!).s);
const painted = (page: Page) =>
  page
    .locator(".lcd")
    .evaluate(
      (lcd) => /([^/]+)[.]jpg/.exec(getComputedStyle(lcd).backgroundImage)?.[1],
    );
const shows = (page: Page, name: string) =>
  expect.poll(() => painted(page)).toBe(name);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
});

for (const [place, [usual, changed]] of Object.entries(pictures))
  test(
    "背景の差分は停止・BET・再読込でも変わらず、デバッグで通常と見比べられる " +
      place,
    async ({ page }, info) => {
      for (const [value, name] of [
        ["alt", changed],
        ["normal", usual],
      ]) {
        await openDebug(page, "draw");
        await page.selectOption("#dailyPlace", place);
        await page.selectOption("#scenery", value);
        await page.click("#moveDaily");
        await expect(page.locator("main")).toHaveAttribute(
          "data-location",
          place,
        );
        await shows(page, name);
        await forceNext(page, "miss");
        await page.keyboard.press("Space");
        await expect(page.locator(".spinning")).toHaveCount(3);
        await shows(page, name);
        for (const key of "213") {
          await page.keyboard.press(key);
          await page.reload();
          await shows(page, name);
          // A restored picture is not an arrival.
          await expect(page.locator(".scene-cut")).toHaveCount(0);
        }
        await page.keyboard.press("b");
        await shows(page, name);
        await page
          .locator(".lcd")
          .screenshot({ path: info.outputPath(place + "-" + value + ".png") });
        expect((await saved(page)).scenery).toEqual({
          place,
          alt: value === "alt",
        });
      }
    },
  );

test("自然な到着で差分を選び、読み込めなくても遊技と会話は続く", async ({
  page,
}) => {
  // Arrive on the next lever, with the lowest display roll.
  await fixTalks(page, [0]);
  await page.route("**/assets/training-room-2.jpg", (route) => route.abort());
  await page.evaluate(
    (s) =>
      window.testSave.setItem(
        "melslot.v3",
        JSON.stringify({ s, sound: false, levels: {} }),
      ),
    {
      ...initial({ place: "diner", remaining: 40, pending: false }),
      since: 52,
      games: 52,
      boost: 17,
      boostView: "second",
      boostTalk: "daily.key.palm",
      scenery: { place: "diner", alt: false },
    },
  );
  await page.reload();
  await forceNext(page, "miss");
  await page.keyboard.press("Space");
  await expect(page.locator("main")).toHaveAttribute(
    "data-location",
    "training-room",
  );
  await expect(page.locator("main")).toHaveAttribute("data-scenery", "");
  expect((await saved(page)).scenery).toEqual({
    place: "training-room",
    alt: true,
  });
  for (const key of "123") await page.keyboard.press(key);
  await expect(page.locator(".spinning")).toHaveCount(0);
  await page.keyboard.press("b");
  await page.keyboard.press("Space");
  await expect(page.locator(".spinning")).toHaveCount(3);
});
