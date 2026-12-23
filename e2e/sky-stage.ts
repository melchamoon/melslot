import type { Page } from "@playwright/test";
import { decideJudge } from "../src/engine/live-judge.ts";
import { mineLoads } from "../src/engine/sky.ts";
import { playGame } from "../test/support.ts";
import { liveJudgeReady } from "./award-state.ts";
import { expect } from "./fixtures.ts";
import { savedGame } from "./save.ts";

export const skyView = "#skyView";
/** The same glass while the guitar of DUAL DRIVE flies. */
export const flightView = skyView + '[data-zone="climb"]';
const roll = 0.98;

/** The blue sevens have landed. The next lever opens STAR MINE. */
export function blueSevens(production = false) {
  const s = liveJudgeReady(roll, production);
  expect(decideJudge(s, () => roll, "blue")).toBe(true);
  return s;
}
/** Every tube is full. The next lever fires them. */
export function loadedTubes(production = false) {
  const s = blueSevens(production);
  for (let i = 0; i < mineLoads; i++) playGame(s, "miss", roll);
  if (production) s.forced = 0;
  expect(s.amount).toMatchObject({ games: mineLoads, left: 1, value: 0 });
  return s;
}

/** The pictures have arrived. Until then the stage only shows results. */
export const stageReady = (page: Page) =>
  expect(page.locator(skyView + " canvas")).toHaveAttribute("data-ready", "", {
    timeout: 15_000,
  });

/** Moves a test-owned clock until the stage waits for the player again. */
export async function playOut(page: Page, state: "rest" | "total") {
  const stage = page.locator(skyView);
  for (let i = 0; i < 60; i++) {
    if ((await stage.getAttribute("data-state")) === state) return;
    await page.clock.fastForward(250);
  }
  await expect(stage).toHaveAttribute("data-state", state);
}

/** Plays an opened stage up to its TOTAL on the page's own clock. */
export async function playToTotal(page: Page) {
  for (;;) {
    await expect(page.locator(".spinning")).toHaveCount(3);
    for (const key of "123") await page.keyboard.press(key);
    if (!(await savedGame(page)).amount) break;
    // The first lever may only complete the volley that is on its way.
    while (!(await savedGame(page)).spin) await page.click("#lowerPanel");
  }
  await expect(page.locator(skyView)).toHaveAttribute("data-state", "total", {
    timeout: 15_000,
  });
}
