import { acceptAward } from "./award-controls.ts";
import { openDebug, forceNext, toggleAuto } from "./debug.ts";
import type { Page, TestInfo } from "@playwright/test";
import { test, expect, createSave } from "./fixtures.ts";
const screenshot = (page: Page, info: TestInfo, name: string) =>
  page.screenshot({
    path: "test-results/" + info.project.name + "/" + name + ".png",
  });
async function force(page: Page, key: string) {
  await forceNext(page, key);
  await page.click("#lowerPanel");
  await expect(page.locator(".spinning")).toHaveCount(3);
  for (const stop of ["1", "2", "3"]) await page.keyboard.press(stop);
}
test("3Dループはボーナス専用。メニュー・2倍オート・軽量設定で映像を休止", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");

  const stage = page.locator("main");
  const bg = page.locator("#backdrop video");
  await force(page, "bonus");
  await expect(page.locator(".lcd>video")).toBeHidden();
  await acceptAward(page);
  await expect(bg).toHaveCount(0);
  for (const key of "123") {
    await page.keyboard.press(key);
    await expect(page.locator("#awardArt[data-confirmed]")).toBeVisible();
    await expect(bg).toHaveCount(0);
  }
  await page.click("#lowerPanel");
  await expect(page.locator("#awardArt")).toBeHidden();
  await expect(stage).toHaveAttribute("data-zone", "bonus");
  await expect(bg).toHaveClass(/ready/);
  expect(
    await bg.evaluate((v: HTMLVideoElement) => [
      v.muted,
      v.loop,
      v.duration,
      v.playbackRate,
    ]),
  ).toEqual([true, true, 4, 1]);
  await expect(stage).toHaveCSS("--beat", "500ms");
  await page.waitForTimeout(520);
  await screenshot(page, info, "bonusLoop");
  await page.click("#data");
  await expect(bg).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(bg).toHaveClass(/ready/);
  await openDebug(page, "run");
  await page.selectOption("#autoSpeed", "2");
  await toggleAuto(page);
  await expect(bg).toHaveCount(0);
  await toggleAuto(page);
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
test("通常・練習・セッション・RUSHは専用一枚絵と曲を使い、3DのMP4を読み込まない", async ({
  page,
}, info) => {
  // A forced miss can still win a SESSION. Keep this tour on the same
  // backdrops until the explicit move to upper RUSH below.
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  const loads: string[] = [];
  page.on("request", (req) => {
    if (/stage-(?:drum|guitar|duo)\.mp4/.test(req.url())) loads.push(req.url());
  });
  await page.goto("/");
  await createSave(page);

  const stage = page.locator("main");
  const check = async (zone: string, music: string, art: RegExp) => {
    await expect(stage).toHaveAttribute("data-zone", zone);
    await expect(stage).toHaveAttribute("data-music", music);
    await expect(page.locator(".lcd")).toHaveCSS("background-image", art);
    await expect(page.locator("#backdrop video")).toHaveCount(0);
  };
  for (const [count, art] of [
    [31, "arcade"],
    [151, "selection"],
    [191, "ready"],
  ] as const) {
    await page.evaluate((g) => {
      const state = JSON.parse(localStorage.getItem("melslot.v1")!);
      state.debug.force = "common";
      state.s.since = state.s.games = g;
      state.s.cue = null;
      state.s.lastClip = "";
      localStorage.setItem("melslot.v1", JSON.stringify(state));
    }, count);
    await page.reload();
    await page.click("#lowerPanel");
    await check("normal", "normal", new RegExp("/" + art + "[.]jpg"));
    await screenshot(page, info, art);
    for (const k of "123") await page.keyboard.press(k);
    await expect(page.locator("#games")).toHaveText(String(count + 1));
  }
  for (const [flag, zone, music, art] of [
    ["prelude", "chance", "songDuo", /backstage[.]jpg/],
    ["cz", "cz", "cz", /session[.]jpg/],
    ["top", "at", "upper", /stage-(red|blue)[.]jpg/],
  ] as const) {
    await force(page, flag);
    if (flag === "prelude") {
      await expect(page.locator(".lcd>video")).toBeHidden();
      await page.click("#lowerPanel");
    }
    if (flag !== "prelude") {
      await forceNext(page, "miss");
      await acceptAward(page);
    } else await page.click(".lcd>video");
    await check(zone, music, art);
    if (flag !== "prelude") {
      const winning = page.locator(
        flag === "top"
          ? "#awardArt[data-confirmed]"
          : "#awardArt[data-kind=cz]",
      );
      for (const key of "123") {
        await page.keyboard.press(key);
        await expect(winning).toBeVisible();
      }
      await forceNext(page, flag === "top" ? "bell" : "miss");
      await page.click("#lowerPanel");
      await check(zone, music, art);
    }
    await page.keyboard.press("1");
    await expect(page.locator("#awardArt")).toBeHidden();
    await screenshot(page, info, zone + "Still");
    for (const k of "23") await page.keyboard.press(k);
  }
  await force(page, "hold");
  await expect(stage).toHaveAttribute("data-zone", "at");
  await expect(page.locator("#backdrop video")).toHaveCount(0);
  expect(loads).toEqual([]);
});
