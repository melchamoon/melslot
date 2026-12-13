import type { Page } from "@playwright/test";
import { initial, start, stop } from "../src/engine/game.ts";
import type { Instrument } from "../src/engine/types.ts";
import { forceNext } from "./debug.ts";
import { expect, test } from "./fixtures.ts";

async function entry(page: Page, track: Instrument) {
  const s = initial();
  s.track = track;
  for (const flag of ["bonus", "common"] as const) {
    expect(start(s, flag, () => 0.99)).toBe(true);
    for (const i of [0, 1, 2]) expect(stop(s, i)).toBe(true);
    if (flag === "bonus") s.left = 61;
  }
  expect(s.left).toBe(46);
  await page.addInitScript((data) => {
    if (!localStorage.getItem("melslot.v1"))
      localStorage.setItem(
        "melslot.v1",
        JSON.stringify({ s: data, levels: {}, sound: false }),
      );
  }, s);
  await page.goto("/");
  await expect(page.locator("#awardArt[data-confirmed]")).toBeVisible();
  await forceNext(page, "common");
  await page.click("#lowerPanel");
  await expect(page.locator("#awardArt")).toBeHidden();
}

async function expectStage(page: Page, angle: string) {
  const lcd = page.locator(".lcd");
  const name = "stage-" + angle + ".webp";
  await expect(lcd).toHaveCSS("background-image", new RegExp(name));
  const dimensions = await lcd.evaluate(async (el) => {
    const still = new Image();
    still.src = getComputedStyle(el).backgroundImage.slice(5, -2);
    await still.decode();
    return [still.naturalWidth, still.naturalHeight];
  });
  expect(dimensions).toEqual([960, 540]);
  await expect(page.locator("#bonusResult")).toBeHidden();
  await expect(page.locator(".scene-cut")).toHaveCount(0);
}

async function blockLoop(page: Page, angle: string) {
  let release!: () => void;
  const ready = new Promise<void>((done) => {
    release = done;
  });
  await page.route("**/assets/stage-" + angle + ".mp4", async (route) => {
    await ready;
    await route.continue();
  });
  return release;
}

const stops = async (page: Page) => {
  for (const i of "123") await page.keyboard.press(i);
};

test("確定明けとカメラ切替で動画が遅れても演奏を保ち、実際の終了時だけ結果を出す", async ({
  page,
}, info) => {
  const drum = await blockLoop(page, "drum");
  const duo = await blockLoop(page, "duo");
  const lcd = page.locator(".lcd");
  const player = page.locator("#backdrop .stageFilm");
  try {
    await entry(page, "drum");
    await expectStage(page, "drum");
    await expect(player).toHaveCSS("opacity", "0");
    await lcd.screenshot({ path: info.outputPath("loading-drum.png") });
    drum();
    await expect(player).toHaveCSS("opacity", "1");

    await stops(page);
    await expectStage(page, "duo");
    await expect(player).toHaveAttribute("data-angle", "duo");
    await expect(player).toHaveCSS("opacity", "0");
    const still = page.locator("#backdrop canvas.stage-still");
    await expect(still).toBeVisible();
    await lcd.screenshot({ path: info.outputPath("solo-to-duo.png") });
    duo();
    await expect(player).toHaveCSS("opacity", "1");
    await expect(still).toHaveCount(0);
  } finally {
    drum();
    duo();
  }

  for (let i = 0; i < 3; i++) {
    await forceNext(page, "common");
    await page.click("#lowerPanel");
    await expectStage(page, "duo");
    await stops(page);
  }
  await expect(page.locator("#bonusResult")).toBeVisible();
  await expect(player).toHaveCount(0);
  await expect(page.locator("#backdrop canvas")).toHaveCount(0);
});

test("動画エラー、復帰、軽量、動き抑制の下絵は同じ奏者のライブ", async ({
  page,
}, info) => {
  await page.route("**/assets/stage-*.mp4", (route) => route.abort());
  await entry(page, "guitar");
  const movie = page.locator("#backdrop video");
  await expect(movie).toHaveCount(0);
  await expectStage(page, "guitar");
  await page.reload();
  await expect(movie).toHaveCount(0);
  await expectStage(page, "guitar");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expectStage(page, "guitar");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.click("#menu");
  await page.selectOption("#moviesMode", "major");
  await page.click("#ok");
  await expect(movie).toHaveCount(0);
  await expectStage(page, "guitar");
  await page
    .locator(".lcd")
    .screenshot({ path: info.outputPath("light-guitar.png") });
  await stops(page);
  await expectStage(page, "duo");
  await expect(movie).toHaveCount(0);
});
