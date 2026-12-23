import { finishDriveJudge, playGame } from "../test/support.ts";
import type { Page } from "@playwright/test";
import type { GameState } from "../src/engine/types.ts";
import { driveAward } from "./award-state.ts";
import { forceNext } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { spinAfterReveal } from "./award-controls.ts";
import { checkSong, listen, played } from "./music-loop.ts";
import { savedGame, seedSave } from "./save.ts";
import { observeTakes, playLog, readyTakes } from "./takes.ts";

function announced() {
  const s = driveAward("strong", 0.2);
  expect(s.bonusNotice?.kind).toBe("legend");
  expect(s.legend).toMatchObject({ total: 0, gains: 0 });
  return s;
}

async function enter(page: Page, s: GameState, fx = 55, music = 0) {
  await observeTakes(page);
  await seedSave(page, { s, sound: true, levels: { fx, music } }, 0.2);
  await page.goto("/");
  await readyTakes(page);
}

const lever = (page: Page) => page.click("#lowerPanel");
const button = (page: Page, reel: number) =>
  page.locator(".stops button").nth(reel);

async function forceSmallGain(page: Page) {
  await forceNext(page, "miss");
  await page.evaluate(() => {
    Math.random = () => 0.02;
  });
}

const strikes = async (page: Page) =>
  (await playLog(page))
    .map(({ key }) => key)
    .filter((key) => ["session", "strongSession", "reelStop"].includes(key));

const small = "overlayResultSmallB";
const medium = "overlayResultMediumB";
const large = "overlayResultLargeB";
const introductions = new Map([
  [small, "overlayIntroAHalf"],
  [medium, "overlayIntroBHalf"],
  [large, "overlayIntroCHalf"],
] as const);

async function sound(page: Page, ...expected: string[]) {
  // Both sirenHigh and stEntry last seven seconds. playLog identifies
  // the actual decoded sample and independently checks its gain.
  const cues = (await playLog(page)).filter(({ key }) =>
    [
      "driveBlackout",
      "sirenHigh",
      "stEntry",
      "jackpot",
      "buildUp",
      "hotCut",
      "overlayResultRainbowA",
      "overlayResultRainbowB",
      small,
      medium,
      large,
      ...introductions.values(),
    ].includes(key),
  );
  expect(cues.map(({ key }) => key)).toEqual(
    expected.flatMap((key) => {
      const intro = [...introductions].find(([result]) => result === key)?.[1];
      return intro ? [intro, key] : [key];
    }),
  );
  for (const [i, item] of cues.entries()) {
    expect(item.offset).toBe(0);
    if (item.key === small || item.key === medium || item.key === large) {
      expect(item.at - cues[i - 1].at).toBeGreaterThan(450);
      expect(item.at - cues[i - 1].at).toBeLessThan(550);
    }
  }
}

async function stopReel(page: Page, index: number) {
  const target = button(page, index);
  await target.click();
  await expect(target).toBeDisabled();
}

async function finish(page: Page) {
  for (const index of [0, 2, 1]) await stopReel(page, index);
  await expect(page.locator(".spinning")).toHaveCount(0);
}

test.use({ viewport: { width: 1280, height: 820 } });

test("暗転後のロゴと同時にサイレン、全停止で通常停止音、第3停止で50枚の上乗せ音", async ({
  page,
}) => {
  const state = announced();
  playGame(state, "miss", 0.2);
  await listen(page);
  await enter(page, state, 55, 30);
  await forceNext(page, "miss");
  const card = page.locator("#awardArt[data-kind=legend][data-confirmed]");
  await expect(card).toBeHidden();
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "judge",
  );
  const lamps = [".stops", ".diamonds"].map((selector) =>
    page.locator(selector),
  );
  for (const lamp of lamps) await expect(lamp).toHaveCSS("filter", "none");
  await sound(page);
  await lever(page);
  await expect(card).toBeHidden();
  await expect(page.locator("#stage")).toHaveText("DUAL DRIVE");
  await expect(page.locator("#driveTotal")).toHaveText("TOTAL 0");
  await sound(page, "driveBlackout");
  const panel = page.locator(".faceplate");
  const wheel = page.locator("#reels");
  const symbols = wheel.locator(".cell");
  await expect(panel).toHaveCSS("filter", "brightness(0.12)");
  await expect(wheel).toHaveCSS("filter", "none");
  await expect(symbols.first()).toHaveCSS("animation-name", "none");
  await expect(symbols.first()).toHaveCSS("filter", "brightness(0.12)");
  await expect(page.locator("#driveEntry strong")).toBeHidden();
  for (const lamp of lamps)
    await expect(lamp).toHaveCSS("filter", "brightness(0.12)");
  await expect(page.locator("#driveEntry strong")).toBeVisible();
  for (const lamp of lamps)
    await expect(lamp).toHaveCSS("filter", "brightness(0.12)");
  await sound(page, "driveBlackout", "sirenHigh");
  await expect(panel).toHaveCSS("filter", "none");
  await expect(wheel).toHaveCSS("filter", "none");
  await expect(symbols.first()).toHaveCSS(
    "animation-name",
    "drive-symbol-flash",
  );
  const lights = await page.evaluate(() => {
    const bay = document.querySelector(".bay")!;
    return [
      ...Array.from(document.querySelectorAll(".cabinet-glass i"), (node) =>
        getComputedStyle(node),
      ),
      getComputedStyle(bay, "::before"),
      getComputedStyle(bay, "::after"),
    ].map((style) => [
      style.animationName,
      style.animationDuration,
      style.animationDelay,
      style.backgroundImage.includes("255, 34, 97"),
    ]);
  });
  for (const light of lights)
    expect(light).toEqual(["cabinet-wave", "1.6s", "0s", true]);
  await expect(page.locator("#driveEntry strong")).toHaveCSS(
    "animation-name",
    "drive-strike",
  );
  await expect(page.locator(".spinning")).toHaveCount(0);
  expect(await played(page)).toEqual([]);
  await expect(page.locator("#driveEntry")).toHaveCount(0, { timeout: 8000 });
  for (const lamp of lamps) await expect(lamp).toHaveCSS("filter", "none");
  await expect(symbols.first()).toHaveCSS("animation-name", "none");
  await expect(symbols.first()).toHaveCSS("filter", "none");
  await expect(page.locator(".spinning")).toHaveCount(0);
  await checkSong(page, "driveBonus");
  const takes = await playLog(page);
  const blackout = takes.find(({ key }) => key === "driveBlackout")!;
  const siren = takes.find(({ key }) => key === "sirenHigh")!;
  expect(siren.at - blackout.at).toBeGreaterThanOrEqual(2890);
  expect(blackout.stop).toBeUndefined();
  expect(siren.stop).toBeUndefined();
  expect(
    (await page.evaluate(() => performance.now())) - siren.at,
  ).toBeGreaterThanOrEqual(2550);
  await forceSmallGain(page);
  await lever(page);
  await stopReel(page, 0);
  await page.keyboard.press("1");
  await expect(page.locator(".spinning")).toHaveCount(2);
  expect(await strikes(page)).toEqual(["reelStop"]);
  await stopReel(page, 2);
  expect(await strikes(page)).toEqual(["reelStop", "reelStop"]);
  await sound(page, "driveBlackout", "sirenHigh");
  await expect(page.locator("#driveTotal")).toHaveText("TOTAL 0");
  await stopReel(page, 1);
  await expect(page.locator("#driveScore")).toHaveText("＋50");
  await sound(page, "driveBlackout", "sirenHigh", small);
  expect(await strikes(page)).toEqual(["reelStop", "reelStop", "reelStop"]);
  await page.click("#menu");
  await page.click("#ok");
  await sound(page, "driveBlackout", "sirenHigh", small);
  await forceNext(page, "replay");
  await page.keyboard.press("b");
  await lever(page);
  await sound(page, "driveBlackout", "sirenHigh", small);
  await finish(page);
  await expect(page.locator("#driveScore")).toHaveText("＋100");
  await sound(page, "driveBlackout", "sirenHigh", small, "hotCut", medium);
});

test("突入中の再読込はサイレンを繰り返さず、次のレバーで1G目を始める", async ({
  page,
}) => {
  const s = announced();
  playGame(s, "miss", 0.2);
  await enter(page, s);
  await lever(page);
  await expect(page.locator("#driveEntry")).toBeVisible();
  const lamps = [".stops", ".diamonds"].map((selector) =>
    page.locator(selector),
  );
  for (const lamp of lamps)
    await expect(lamp).toHaveAttribute("data-lamp-off", "");
  await expect(page.locator(".faceplate")).toHaveAttribute("data-lamp-off", "");
  await expect(page.locator("#reels .cell").first()).toHaveCSS(
    "animation-name",
    "none",
  );
  await sound(page, "driveBlackout");
  expect(await savedGame(page)).toMatchObject({
    judge: null,
    spin: null,
    games: s.games,
    totalIn: s.totalIn,
    legend: { gains: 0, total: 0 },
  });
  await page.reload();
  await readyTakes(page);
  await expect(page.locator("#driveEntry")).toHaveCount(0);
  await expect(page.locator(".faceplate")).toHaveCSS("filter", "none");
  await expect(page.locator("#reels .cell").first()).toHaveCSS(
    "animation-name",
    "none",
  );
  for (const lamp of lamps) await expect(lamp).toHaveCSS("filter", "none");
  await expect(page.locator(".spinning")).toHaveCount(0);
  await sound(page);
  await forceSmallGain(page);
  await lever(page);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await finish(page);
  await sound(page, small);
});

test("300枚の虹カットイン音は最初に止めたリールで一度だけ鳴る", async ({
  page,
}) => {
  const s = announced();
  finishDriveJudge(s);
  await enter(page, s);
  await forceNext(page, "melon");
  await lever(page);
  await sound(page);
  await stopReel(page, 2);
  await sound(page, "overlayResultRainbowA");
  expect(await strikes(page)).toEqual(["reelStop"]);
  await stopReel(page, 0);
  await sound(page, "overlayResultRainbowA");
  await stopReel(page, 1);
  await expect(page.locator("#driveScore")).toHaveText("＋300");
  await sound(page, "overlayResultRainbowA", large);
});

test("最終ゲームの途中復帰で突入音は復唱せず、最後の100枚とDUAL BONUSの0・30・100・500枚を区別", async ({
  page,
}) => {
  const s = announced();
  finishDriveJudge(s);
  for (let i = 0; i < 6; i++) playGame(s, "miss", 0.02);
  await enter(page, s);
  await forceNext(page, "replay");
  await lever(page);
  await stopReel(page, 0);
  await sound(page, "hotCut");
  expect(await strikes(page)).toEqual(["reelStop"]);
  await page.reload();
  await readyTakes(page);
  await expect(page.locator(".spinning")).toHaveCount(2);
  await stopReel(page, 2);
  await sound(page);
  await stopReel(page, 1);
  await expect(page.locator("#driveScore")).toHaveText("＋100");
  await sound(page, medium);
  await page.keyboard.press("b");
  await expect(page.locator("#driveScore")).toHaveText("400");
  await sound(page, medium, "overlayResultRainbowB");
  await page.keyboard.press("b");
  await sound(page, medium, "overlayResultRainbowB");

  const heard = [medium, "overlayResultRainbowB"];
  for (const [flag, value, cue] of [
    ["common", 0, ""],
    ["cherry", 30, small],
    ["strong", 100, medium],
    ["middleCherry", 500, large],
  ] as const) {
    await forceNext(page, flag);
    await lever(page);
    await expect(page.locator("#stage")).toHaveText("DUAL BONUS");
    await stopReel(page, 0);
    await stopReel(page, 2);
    await sound(page, ...heard);
    await stopReel(page, 1);
    expect((await savedGame(page)).legend?.value).toBe(value);
    if (cue) heard.push(cue);
    await sound(page, ...heard);
  }
  const log = await playLog(page);
  expect(log.filter((play) => play.key === "bell")).toHaveLength(1);
  expect(log.filter((play) => play.key === "strongSession")).toHaveLength(1);
  expect(log.filter((play) => play.key === "reelStop")).toHaveLength(14);
});

for (const clip of ["legend", "finale"] as const) {
  test(
    "DUAL BONUS終了後の確定・LIVE JUDGE・再演を別々のレバーで進める " + clip,
    async ({ page }) => {
      const s = announced();
      finishDriveJudge(s);
      for (let i = 0; i < 7; i++)
        playGame(
          s,
          clip === "finale" ? "strong" : "miss",
          clip === "finale" ? 0.999 : 0,
        );
      while (s.mode === "bonus" && s.left > 15) playGame(s, "bell", 0.98);
      playGame(s, "bell", 0);
      expect(s.bonusResult?.kind).toBe("legend");
      if (clip === "finale") expect(s.mode).toBe("finale");
      else expect(s.verdict).toMatchObject({ kind: "legend", clip });
      await enter(page, s);
      await lever(page);
      await expect(page.locator("#bonusResult")).toBeVisible();
      if (clip === "finale") {
        await forceNext(page, "orderBell");
        await lever(page);
        await expect(page.locator(".lcd > video")).toBeVisible();
        await expect(page.locator(".stops button[data-nav]")).toHaveCount(3);
        const film = page.locator(".lcd > video");
        for (const i of (await savedGame(page)).spin!.nav!) {
          await stopReel(page, i);
          await expect(film).toBeVisible();
        }
        const time = () =>
          film.evaluate((v: HTMLVideoElement) => v.currentTime);
        const settled = await time();
        await expect.poll(time).toBeGreaterThan(settled);
        expect(await savedGame(page)).toMatchObject({
          mode: "finale",
          left: 9,
          judge: null,
        });
        for (let i = 0; i < 9; i++) {
          await forceNext(page, "miss");
          await lever(page);
          await expect(film).toBeVisible();
          await finish(page);
        }
        await sound(page);
      } else await forceNext(page, "miss");
      await lever(page);
      await expect(page.locator(".lcd > video")).toBeHidden();
      // The heading is written when the reveal releases the reels.
      await spinAfterReveal(page);
      await expect(page.locator("#awardArt[data-confirmed] > div")).toHaveText(
        "ボーナス確定",
      );
      await expect(page.locator("#driveTotal")).toBeHidden();
      await sound(page, "jackpot");
      await finish(page);
      await sound(page, "jackpot");
      expect(await savedGame(page)).toMatchObject({
        bonusNotice: { kind: "legend", clip },
        left: 7,
        legend: { gains: 0, total: 0 },
      });
      await forceNext(page, "miss");
      await lever(page);
      await expect(page.locator("#judgeView")).toHaveAttribute(
        "data-step",
        "live",
      );
      await expect(page.locator("#driveTotal")).toBeHidden();
      await finish(page);
      await expect(page.locator("#judgeView")).toHaveAttribute(
        "data-step",
        "ready",
      );
      await sound(page, "jackpot");
      const before = await savedGame(page);
      await lever(page);
      await expect(page.locator("#driveTotal")).toBeVisible({ timeout: 8000 });
      await expect(page.locator("#driveEntry")).toHaveCount(0, {
        timeout: 8000,
      });
      await sound(page, "jackpot", "driveBlackout", "sirenHigh");
      const after = await savedGame(page);
      expect([after.games, after.totalIn, after.left, after.spin]).toEqual([
        before.games,
        before.totalIn,
        7,
        null,
      ]);
      await expect(page.locator(".spinning")).toHaveCount(0);
      await forceSmallGain(page);
      await lever(page);
      await finish(page);
      await sound(page, "jackpot", "driveBlackout", "sirenHigh", small);
    },
  );
}

for (const mute of ["SEゼロ", "全体消音"] as const) {
  test(
    mute + "は突入・加算とも無音。途中の音量復帰では過去の音を再生しない",
    async ({ page }) => {
      const s = announced();
      playGame(s, "miss", 0.2);
      await enter(page, s, mute === "SEゼロ" ? 0 : 55);
      if (mute === "全体消音") {
        await page.click("#sound");
        await expect(page.locator("#sound")).toHaveAttribute(
          "aria-pressed",
          "false",
        );
      }
      await lever(page);
      await expect(page.locator("#driveEntry")).toBeVisible();
      await expect(page.locator("#driveEntry")).toHaveCount(0, {
        timeout: 8000,
      });
      await forceSmallGain(page);
      await lever(page);
      await finish(page);
      await expect(page.locator("#driveScore")).toHaveText("＋50");
      expect(await playLog(page)).toEqual([]);
      if (mute === "SEゼロ") {
        await page.click("#menu");
        await page.fill("#fx", "55");
        await page.click("#ok");
      } else {
        await page.click("#sound");
        await expect(page.locator("#sound")).toHaveAttribute(
          "aria-pressed",
          "true",
        );
      }
      await sound(page);
      await forceNext(page, "replay");
      await lever(page);
      await finish(page);
      await sound(page, "hotCut", medium);
    },
  );
}
