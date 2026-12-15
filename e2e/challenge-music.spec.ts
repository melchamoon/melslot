import type { Page } from "@playwright/test";
import { songTracks, tracks } from "../src/tracks.ts";
import { forceDetails } from "./debug.ts";
import { expect, test, pullLever } from "./fixtures.ts";
import { listenForAudio } from "./observe.ts";

async function play(page: Page) {
  await page.click("#lowerPanel");
  for (const key of ["1", "2", "3"]) await page.keyboard.press(key);
}

for (const movies of ["all", "off"] as const)
  test(`動画設定 ${movies} で課題曲を頭出しし、3G中は再始動せずCZ曲に移る`, async ({
    page,
  }) => {
    await page.addInitScript(listenForAudio);
    await page.addInitScript(() => {
      Math.random = () => 0.98;
    });
    await page.goto("/");
    await page.click("#menu");
    await page.emulateMedia({
      reducedMotion: movies === "all" ? "no-preference" : "reduce",
    });
    await page.click("#ok");
    const stage = page.locator("main");
    const current = () =>
      page.evaluate(() => window.filmEvents.at(-1) ?? [0, 0]);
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
      expect(await page.evaluate(() => window.filmEvents.length)).toBe(
        practice,
      );
      await page.click("#lowerPanel");
      await expect(stage).toHaveAttribute("data-music", id);
      await expect(page.locator(".lcd > video")).toBeHidden();
      if (movies === "all")
        await expect(page.locator(".lcd > .challenge-intro")).toHaveAttribute(
          "data-track",
          track,
        );
      else await expect(page.locator(".lcd > .challenge-intro")).toHaveCount(0);
      const length = 3840 / tracks[id][1];
      await expect
        .poll(async () => Math.abs((await current())[0] - length))
        .toBeLessThan(0.08);
      expect((await current())[1]).toBe(0);
      const count = await page.evaluate(() => window.filmEvents.length);
      for (const key of "123") await page.keyboard.press(key);
      await expect(stage).toHaveAttribute("data-music", id);
      for (let g = 0; g < 2; g++) {
        await play(page);
        await expect(stage).toHaveAttribute("data-music", id);
        expect(await page.evaluate(() => window.filmEvents.length)).toBe(count);
      }
      await expect(page.locator("#suspense")).toBeVisible();
      await pullLever(page);
      if (movies === "all") await page.locator(".spinning").first().waitFor();
      await expect(stage).toHaveAttribute("data-music", "cz");
      await expect
        .poll(async () => (await current())[0])
        .toBeCloseTo(1881600 / 44100, 4);
      for (const key of "123") await page.keyboard.press(key);
    }
  });
