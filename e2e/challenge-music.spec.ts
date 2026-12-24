import type { Page } from "@playwright/test";
import { loopSeconds, openingOf, songTracks } from "../src/tracks.ts";
import { forceDetails } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { listenForAudio } from "./observe.ts";

async function play(page: Page) {
  await page.click("#lowerPanel");
  for (const key of ["1", "2", "3"]) await page.keyboard.press(key);
}

test(`課題曲を頭出しし、3G中は再始動せずCZ曲に移る`, async ({ page }) => {
  await listenForAudio(page);
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.goto("/");
  await page.click("#menu");
  await page.click("#ok");
  const stage = page.locator("main");
  const current = () => page.evaluate(() => window.filmEvents.at(-1) ?? [0, 0]);
  for (const [track, id] of Object.entries(songTracks)) {
    const before = await stage.getAttribute("data-music");
    await forceDetails(page, "practice8", { game: "7", track });
    await play(page);
    await expect(stage).toHaveAttribute("data-music", before!);
    await play(page);
    await expect(stage).toHaveAttribute("data-music", "chance");
    await expect
      .poll(async () => (await current())[0])
      .toBeCloseTo(1451521 / 44100, 4);
    const practice = await page.evaluate(() => window.filmEvents.length);
    await play(page);
    await expect(stage).toHaveAttribute("data-music", "chance");
    expect(await page.evaluate(() => window.filmEvents.length)).toBe(practice);
    await page.click("#lowerPanel");
    await expect(stage).toHaveAttribute("data-music", id);
    await expect(page.locator(".lcd > video")).toBeHidden();
    await expect(page.locator(".lcd > .challenge-intro")).toHaveAttribute(
      "data-track",
      track,
    );
    const length = loopSeconds(id);
    await expect
      .poll(async () => Math.abs((await current())[0] - length))
      .toBeLessThan(0.08);
    const { from, downbeat } = openingOf(id);
    expect((await current())[1]).toBeGreaterThanOrEqual(from);
    expect((await current())[1]).toBeLessThanOrEqual(downbeat);
    const count = await page.evaluate(() => window.filmEvents.length);
    for (const key of "123") await page.keyboard.press(key);
    await expect(stage).toHaveAttribute("data-music", id);
    for (let g = 0; g < 2; g++) {
      await play(page);
      await expect(stage).toHaveAttribute("data-music", id);
      expect(await page.evaluate(() => window.filmEvents.length)).toBe(count);
    }
    await expect(page.locator("#suspense")).toBeVisible();
    await page.click("#lowerPanel");
    await expect(page.locator(".spinning")).toHaveCount(3, { timeout: 10000 });
    await expect(stage).toHaveAttribute("data-music", "cz");
    await expect
      .poll(async () => (await current())[0])
      .toBeCloseTo(1881600 / 44100, 4);
    for (const key of "123") await page.keyboard.press(key);
  }
});
