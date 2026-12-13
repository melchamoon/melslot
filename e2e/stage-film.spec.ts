import type { Page, TestInfo } from "@playwright/test";
import { test, expect } from "./fixtures.ts";
const screenshot = (page: Page, info: TestInfo, name: string) =>
  page.screenshot({
    path: "test-results/" + info.project.name + "/" + name + ".png",
  });
async function force(page: Page, key: string) {
  await page.click("#menu");
  await page.selectOption("#force", key);
  await page.click("#ok");
  await page.click("#start");
  for (const stop of ["1", "2", "3"]) await page.keyboard.press(stop);
}
test("CZと上位ATの演奏をBPMに合わせ、メニュー・大演出・2倍オート中は背景を休む", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.click("#fast");
  const bg = page.locator("#backdrop video");
  await force(page, "cz");
  await expect(page.locator(".lcd>video")).toBeVisible();
  await expect(bg).toHaveCount(0);
  await page.click(".lcd>video");
  await expect(bg).toHaveAttribute("data-angle", "drum");
  await expect(bg).toHaveClass(/ready/);
  expect(
    await bg.evaluate((v: HTMLVideoElement) => v.playbackRate),
  ).toBeCloseTo(1.25, 2);
  await page.click("#start");
  await page.waitForTimeout(720);
  await screenshot(page, info, "sessionLoop");
  await page.click("#data");
  await expect(bg).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(bg).toHaveClass(/ready/);
  for (const stop of ["3", "2", "1"]) await page.keyboard.press(stop);
  await force(page, "top");
  await page.click(".lcd>video");
  await expect(bg).toHaveClass(/ready/);
  expect(
    await bg.evaluate((v: HTMLVideoElement) => v.playbackRate),
  ).toBeCloseTo(1.6, 2);
  await page.waitForTimeout(380);
  await screenshot(page, info, "topLoop");
  await page.click("#menu");
  await page.selectOption("#autoSpeed", "2");
  await page.click("#ok");
  await page.click("#auto");
  await expect(bg).toHaveCount(0);
  await page.click("#auto");
  await expect(bg).toHaveClass(/ready/);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(bg).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(bg).toHaveClass(/ready/);
  await page.click("#menu");
  await page.selectOption("#moviesMode", "major");
  await page.click("#ok");
  await expect(bg).toHaveCount(0);
  expect(errors).toEqual([]);
});
test("楽器練習の終盤で背景がループし、通常時と押し順の操作を継続できる", async ({
  page,
}, info) => {
  await page.goto("/");
  await page.click("#fast");
  const bg = page.locator("#backdrop video");
  for (const [count, part] of [
    [51, "drum"],
    [151, "guitar"],
    [191, "duo"],
  ] as const) {
    await page.evaluate((g) => {
      const state = JSON.parse(localStorage.getItem("melslot.v1")!);
      state.force = "common";
      state.s.since = g;
      state.s.games = g;
      state.s.cue = null;
      state.s.lastClip = "";
      localStorage.setItem("melslot.v1", JSON.stringify(state));
    }, count);
    await page.reload();
    await expect(bg).toHaveAttribute("data-angle", part);
    await expect(bg).toHaveClass(/ready/);
    const volume = await bg.evaluate((v: HTMLVideoElement) => [
      v.muted,
      v.loop,
      v.duration,
      v.playbackRate,
    ]);
    expect(volume).toEqual([true, true, 4, 1]);
    await page.click("#start");
    await page.waitForTimeout(550);
    await screenshot(page, info, "loop-" + part);
    for (const k of ["1", "2", "3"]) await page.keyboard.press(k);
    await expect(page.locator("#games")).toHaveText(String(count + 1));
  }
  await force(page, "hold");
  await expect(bg).toHaveAttribute("data-angle", "duo");
  await expect(bg).toHaveClass(/ready/);
  await page.waitForTimeout(550);
  await screenshot(page, info, "holdLoop");
  await page.click("#start");
  for (let n = 0; n < 3; n++) await page.click("#start");
  await expect(page.locator("#games")).toHaveText("194");
});
