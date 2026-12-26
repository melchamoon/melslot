import { finishDriveJudge, flyDrive, playGame } from "../test/support.ts";
import type { Page } from "@playwright/test";
import type { GameState } from "../src/engine/types.ts";
import { openJudge } from "../src/engine/live-judge.ts";
import { basicCues } from "../src/sample-bank.ts";
import { driveAward } from "./award-state.ts";
import { forceNext } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { readLamps } from "./lamps.ts";
import { spinAfterReveal } from "./award-controls.ts";
import { checkSong, listen, played } from "./music-loop.ts";
import { afterSkillIntro, savedGame, seedSave } from "./save.ts";
import { flightView, stageReady } from "./sky-stage.ts";
import { observeTakes, playLog, readyTakes, strikeLog } from "./takes.ts";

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
  await readyTakes(page, fx ? undefined : basicCues);
}

const lever = (page: Page) => page.click("#lowerPanel");
const button = (page: Page, reel: number) =>
  page.locator(".stops button").nth(reel);

/** The cabinet's own sounds. A stage in the sky strikes its own. */
const cabinet = async (page: Page) =>
  (await playLog(page))
    .map(({ key }) => key)
    .filter((key) =>
      ["bell", "session", "strongSession", "cherry", "reelStop"].includes(key),
    );
const strikes = async (page: Page) =>
  (await strikeLog(page)).map(({ cue }) => cue);

async function sound(page: Page, ...expected: string[]) {
  // Both sirenHigh and stEntry last seven seconds. playLog identifies
  // the actual decoded sample and independently checks its gain.
  const cues = (await playLog(page)).filter(
    ({ key }) =>
      ["driveBlackout", "sirenHigh", "stEntry", "jackpot"].includes(key) ||
      ["buildUp", "hotCut"].includes(key) ||
      key.startsWith("overlay"),
  );
  expect(cues.map(({ key }) => key)).toEqual(expected);
  for (const { offset } of cues) expect(offset).toBe(0);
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

test("暗転後のロゴと同時にサイレン、上乗せ中は停止音の代わりに舞台の音を鳴らす", async ({
  page,
}) => {
  const state = announced();
  expect(openJudge(state)).toBe(true);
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
  await sound(page, "driveBlackout");
  const panel = page.locator(".faceplate");
  const housing = page.locator(".housing");
  const wheel = page.locator("#reels");
  const symbols = wheel.locator(".cell");
  await expect(panel).toHaveCSS("filter", "brightness(0.12)");
  await expect(housing).toHaveCSS("filter", "brightness(0.12)");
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
  await expect(housing).toHaveCSS("filter", "none");
  await expect(wheel).toHaveCSS("filter", "none");
  await expect(symbols.first()).toHaveCSS(
    "animation-name",
    "drive-symbol-flash",
  );
  for (const lamp of Object.values(await page.evaluate(readLamps)))
    expect(lamp).toMatchObject({
      name: expect.stringMatching(/^lamp-(wave|spin)$/),
      duration: 1.6,
      band: expect.stringContaining("255, 34, 97"),
    });
  await expect(page.locator("#driveEntry")).toHaveAttribute("data-strike", "");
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
  // The first lever opens the flight with a sound of its own.
  await stageReady(page);
  expect(await strikes(page)).toEqual([]);
  await forceNext(page, "bell");
  await lever(page);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect.poll(() => strikes(page)).toContain("title");
  for (const index of [0, 2, 1]) {
    const before = (await strikes(page)).length;
    await stopReel(page, index);
    await expect.poll(async () => (await strikes(page))[before]).toBe("stop");
  }
  // Neither the reels nor the bell of the cabinet add anything to it.
  expect(await cabinet(page)).toEqual([]);
  await expect.poll(() => strikes(page)).toContain("rise");
  const show = await strikes(page);
  await page.click("#menu");
  await page.click("#ok");
  await sound(page, "driveBlackout", "sirenHigh");
  expect(await strikes(page)).toEqual(show);
});

test("突入中の再読込はサイレンを繰り返さず、次のレバーで1G目を始める", async ({
  page,
}) => {
  const s = announced();
  expect(openJudge(s)).toBe(true);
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
    left: 10,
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
  await stageReady(page);
  await lever(page);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await finish(page);
  await sound(page);
  await expect.poll(() => strikes(page)).toContain("title");
});

test("合計は確定音を一度だけ鳴らし、復元では繰り返さない。DUAL BONUSの0・30・100・500枚を区別", async ({
  page,
}) => {
  const s = announced();
  finishDriveJudge(s);
  while (s.left) playGame(s, "bell", 0.2);
  await enter(page, s);
  await stageReady(page);
  await forceNext(page, "miss");
  await lever(page);
  await stopReel(page, 0);
  await stopReel(page, 2);
  await page.reload();
  await readyTakes(page);
  await stageReady(page);
  await expect(page.locator(".spinning")).toHaveCount(1);
  await sound(page);
  expect(await strikes(page)).toEqual([]);
  await stopReel(page, 1);
  const flight = page.locator(flightView);
  await expect(flight).toHaveAttribute("data-state", "total", {
    timeout: 15_000,
  });
  const ending = await strikes(page);
  expect(ending.filter((cue) => cue === "finale")).toHaveLength(1);
  expect(ending.at(-1)).toBe("finale");
  expect(await cabinet(page)).toEqual([]);
  await page.reload();
  await readyTakes(page);
  await stageReady(page);
  await expect(flight).toHaveAttribute("data-state", "total");
  expect(await strikes(page)).toEqual([]);

  // A game without medals sounds like any other bonus game. The rest belong
  // to the glass over the film.
  const glass = page.locator("#driveNotes canvas");
  for (const [flag, value, cue] of [
    ["common", 0, ""],
    ["cherry", 30, "pay"],
    ["strong", 100, "large"],
    ["middleCherry", 500, "rainbow"],
  ] as const) {
    await forceNext(page, flag);
    await lever(page);
    await expect(page.locator("#stage")).toHaveText("DUAL BONUS");
    if (flag === "middleCherry") {
      await expect(page.locator("#parody")).toHaveAttribute("data-id", "shop");
      for (const reel of [0, 2, 1]) await stopReel(page, reel);
      expect((await savedGame(page)).legend?.value).toBe(500);
      continue;
    }
    await expect(glass).toHaveAttribute("data-ready", "", { timeout: 15_000 });
    const before = await strikes(page);
    const own = await cabinet(page);
    for (const reel of [0, 2, 1]) await stopReel(page, reel);
    expect((await savedGame(page)).legend?.value).toBe(value);
    if (cue) {
      await expect
        .poll(async () => (await strikes(page)).slice(before.length))
        .toContain(cue);
      expect(await cabinet(page)).toEqual(own);
    } else {
      expect(await strikes(page)).toEqual(before);
      expect((await cabinet(page)).slice(own.length)).toEqual([
        "reelStop",
        "reelStop",
        "reelStop",
        "bell",
      ]);
    }
  }
  await sound(page);
});

for (const clip of ["legend", "finale"] as const) {
  test(
    "DUAL BONUS終了後の確定・LIVE JUDGE・再演を別々のレバーで進める " + clip,
    async ({ page }) => {
      const s = announced();
      finishDriveJudge(s);
      if (clip === "legend") flyDrive(s, 0.4);
      else {
        // Every strong draw climbs, up to the moon.
        while (s.left) playGame(s, "strong", 0.98);
        playGame(s, "miss", 0.98);
      }
      while (s.mode === "bonus" && s.left > 15) playGame(s, "bell", 0.98);
      playGame(s, "bell", 0);
      expect(s.bonusResult?.kind).toBe("legend");
      if (clip === "finale") {
        expect(s.mode).toBe("finale");
        // Paying out the climb to the moon already took us past 200G.
        s.skills = afterSkillIntro();
      } else expect(s.verdict).toMatchObject({ kind: "legend", clip });
      await enter(page, s);
      await lever(page);
      await expect(page.locator("#bonusResult")).toBeVisible();
      if (clip === "finale") {
        await forceNext(page, "redBell");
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
      await expect(page.locator("#awardArt[data-confirmed] strong")).toHaveText(
        "ボーナス確定",
      );
      await expect(page.locator(flightView)).toBeHidden();
      await sound(page, "jackpot");
      await finish(page);
      await sound(page, "jackpot");
      expect(await savedGame(page)).toMatchObject({
        bonusNotice: { kind: "legend", clip },
        left: 10,
        legend: { gains: 0, total: 0 },
      });
      await lever(page);
      await expect(page.locator("#judgeView")).toHaveAttribute(
        "data-step",
        "ready",
      );
      await expect(page.locator(flightView)).toBeHidden();
      await sound(page, "jackpot");
      const before = await savedGame(page);
      await lever(page);
      await expect(page.locator("#driveEntry")).toHaveCount(1);
      await expect(page.locator("#driveEntry")).toHaveCount(0, {
        timeout: 8000,
      });
      await expect(page.locator(flightView)).toBeVisible();
      await sound(page, "jackpot", "driveBlackout", "sirenHigh");
      const after = await savedGame(page);
      expect([after.games, after.totalIn, after.left, after.spin]).toEqual([
        before.games,
        before.totalIn,
        10,
        null,
      ]);
      await expect(page.locator(".spinning")).toHaveCount(0);
      await lever(page);
      await finish(page);
      await sound(page, "jackpot", "driveBlackout", "sirenHigh");
    },
  );
}

for (const mute of ["SEゼロ", "全体消音"] as const) {
  test(
    mute + "は突入・加算とも無音。途中の音量復帰では過去の音を再生しない",
    async ({ page }) => {
      const s = announced();
      expect(openJudge(s)).toBe(true);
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
      await stageReady(page);
      await forceNext(page, "bell");
      await lever(page);
      await finish(page);
      await expect(page.locator(flightView)).not.toHaveAttribute(
        "data-total",
        "0",
      );
      expect(await playLog(page)).toEqual([]);
      expect(await strikes(page)).toEqual([]);
      if (mute === "SEゼロ") {
        await page.click("#menu");
        await page.fill("#fx", "55");
        await page.click("#ok");
        await readyTakes(page);
      } else {
        await page.click("#sound");
        await expect(page.locator("#sound")).toHaveAttribute(
          "aria-pressed",
          "true",
        );
      }
      await sound(page);
      expect(await strikes(page)).toEqual([]);
      await forceNext(page, "replay");
      await lever(page);
      await finish(page);
      await expect.poll(() => strikes(page)).toContain("stop");
      await sound(page);
    },
  );
}
