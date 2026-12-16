import { acceptAward } from "./award-controls.ts";
import { openDebug, forceNext, toggleAuto } from "./debug.ts";
import type { Page, TestInfo } from "@playwright/test";
import { test, expect } from "./fixtures.ts";
import { initial } from "../src/engine/game.ts";
import { enterBonus } from "./bonus-entry.ts";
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
  // The LIVE JUDGE confirmation still belongs to the RUSH stage.
  await force(page, "judge");
  await expect(page.locator(".lcd>video")).toBeHidden();
  await acceptAward(page);
  await expect(bg).toHaveCount(0);
  for (const key of "123") {
    await page.keyboard.press(key);
    await expect(page.locator("#awardArt[data-confirmed]")).toBeVisible();
    await expect(bg).toHaveCount(0);
  }
  // Continue from the decided seven. Its first paid lever opens the stage.
  await page.evaluate(
    (s) => {
      localStorage.setItem(
        "melslot.v2",
        JSON.stringify({ s, sound: false, levels: {} }),
      );
    },
    enterBonus(initial(), "bonus"),
  );
  await page.reload();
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
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.click("#ok");
  await expect(bg).toHaveCount(0);
  expect(errors).toEqual([]);
});

async function watchStillStage(page: Page) {
  // Keep SESSION on the same stage even when a forced miss can win.
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  const loads: string[] = [];
  page.on("request", (req) => {
    if (/stage-(?:drum|guitar|duo)\.mp4/.test(req.url())) loads.push(req.url());
  });
  const stage = page.locator("main");
  const check = async (zone: string, music: string, art: RegExp) => {
    await expect(stage).toHaveAttribute("data-zone", zone);
    await expect(stage).toHaveAttribute("data-music", music);
    await expect(page.locator(".lcd")).toHaveCSS("background-image", art);
    await expect(page.locator("#backdrop video")).toHaveCount(0);
  };
  return { stage, check, loads };
}

for (const [count, art, name] of [
  [31, "arcade", "ゲームセンター"],
  [151, "selection", "ふたりの選曲"],
  [191, "ready", "最終フレーズ"],
] as const) {
  test(
    name + "は通常曲と専用の一枚絵を使い、3DのMP4を読み込まない",
    async ({ page }, info) => {
      const { check, loads } = await watchStillStage(page);
      await page.addInitScript(
        (s) => {
          localStorage.setItem(
            "melslot.v2",
            JSON.stringify({
              s,
              sound: false,
              levels: {},
              debug: { force: "common" },
            }),
          );
        },
        { ...initial(), since: count, games: count },
      );
      await page.goto("/");
      await page.click("#lowerPanel");
      await check("normal", "normal", new RegExp("/" + art + "[.]jpg"));
      await screenshot(page, info, art);
      for (const k of "123") await page.keyboard.press(k);
      await expect(page.locator("#games")).toHaveText(String(count + 1));
      expect(loads).toEqual([]);
    },
  );
}

for (const [flag, name, zone, music, art] of [
  ["prelude", "楽曲チャレンジ", "chance", "songDuo", /backstage[.]jpg/],
  ["cz", "セッション", "cz", "cz", /session[.]jpg/],
  ["top", "上位RUSHとSTの物語", "at", "upper", /stage-(red|blue)[.]jpg/],
] as const) {
  test(
    name + "は専用の一枚絵と曲を使い、3DのMP4を読み込まない",
    async ({ page }, info) => {
      const { stage, check, loads } = await watchStillStage(page);
      await page.goto("/");
      await force(page, flag);
      if (flag === "prelude") {
        await expect(page.locator(".lcd>video")).toBeHidden();
        await page.click("#lowerPanel");
        await expect(page.locator(".lcd > .challenge-intro")).toHaveAttribute(
          "data-track",
          "duo",
        );
        await expect(page.locator(".lcd>video")).toBeHidden();
      } else {
        await forceNext(page, "miss");
        await acceptAward(page);
      }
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
      if (flag === "top") {
        await force(page, "hold");
        await expect(stage).toHaveAttribute("data-zone", "at");
        await expect(page.locator("#backdrop video")).toHaveCount(0);
      }
      expect(loads).toEqual([]);
    },
  );
}
