import { pathToFileURL } from "node:url";
import type { Page } from "@playwright/test";
import { travelMs } from "../src/blue-collect.ts";
import { expectedGain, observeTakes, playLog, readyTakes } from "./takes.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import { decideJudge } from "../src/engine/live-judge.ts";
import type { GameState } from "../src/engine/types.ts";
import { expectChimes, observeChimes, readyChimes } from "./chimes.ts";
import { forceNext } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { checkSong, listen, played as music } from "./music-loop.ts";

const read = (page: Page): Promise<GameState> =>
  page.evaluate(() => JSON.parse(localStorage.getItem("melslot.v2")!).s);
const pull = (page: Page) => page.click("#lowerPanel");
const gain = "overlayResultSmallA";
const intro = "overlayIntroAHalf";
const win = "hotCut";

// Build both checkpoints with played games. A reload must resume the most
// recent real input, never reapply the original checkpoint or its sound.
async function prepare(
  page: Page,
  at: "ready" | "300",
  roll: number,
  movies: "all" | "major" | "off" = "off",
) {
  const s = initial();
  function spin(flag: "judge" | "miss" | "", r: number) {
    expect(start(s, flag, () => r)).toBe(true);
    for (const i of [0, 1, 2]) expect(stop(s, i)).toBe(true);
  }
  for (const flag of ["judge", "miss", "miss"] as const) spin(flag, 0.98);
  expect(s.judge?.step).toBe("ready");
  if (at === "300") {
    expect(decideJudge(s, () => 0.01)).toBe(true);
    for (let game = 0; game < 6; game++) spin("", 0.98);
    expect(s.amount).toMatchObject({ kind: "blue", value: 300, games: 6 });
    expect(s.bonusProgress?.games).toBe(6);
  }
  await page.emulateMedia({
    reducedMotion: movies === "off" ? "reduce" : "no-preference",
  });
  await observeTakes(page);
  await page.addInitScript(observeChimes);
  await page.addInitScript(
    ({ seed, random }) => {
      if (!localStorage.getItem("melslot.v2"))
        localStorage.setItem(
          "melslot.v2",
          JSON.stringify({ s: seed, sound: true }),
        );
      Math.random = () => random;
    },
    { seed: s, random: roll },
  );
}

async function check(page: Page, value: number, ...sounds: string[]) {
  await expect(page.locator(".judge-value")).toHaveText(String(value));
  await score(page, ...sounds);
}

async function ready(page: Page) {
  await readyChimes(page);
  await readyTakes(page);
}

async function score(page: Page, ...sounds: string[]) {
  await expectChimes(page, ...sounds.filter((k) => k !== win && k !== gain));
  const accents = (await playLog(page)).filter(
    ({ key }) =>
      key === gain || key === win || key === intro || key === "blueGain",
  );
  expect(accents.map(({ key }) => key)).toEqual(
    sounds.flatMap((key) =>
      key === gain ? [intro, gain] : key === win ? [win] : [],
    ),
  );
  for (const [index, item] of accents.entries()) {
    expect(item.gain).toBeCloseTo(expectedGain(item.key), 5);
    if (item.key === gain) {
      const wait = item.at - accents[index - 1].at;
      expect(wait).toBeGreaterThan(450);
      expect(wait).toBeLessThan(550);
    }
  }
}

async function reload(page: Page, value: number) {
  const before = await read(page);
  await page.reload();
  await ready(page);
  await check(page, value);
  const after = await read(page);
  expect(after.amount).toEqual(before.amount);
  expect(after.amountResult).toEqual(before.amountResult);
  expect(after.spin).toEqual(before.spin);
  expect(after.bonusProgress).toEqual(before.bonusProgress);
}

test("青7は継続役の第3停止でだけ加算音が鳴り、次の共通ベルで確定する", async ({
  page,
}) => {
  await page.addInitScript(listen);
  await prepare(page, "300", 0.01);
  await page.goto("/");
  await ready(page);
  await check(page, 300);
  await forceNext(page, "replay");
  await pull(page);
  await check(page, 300);
  await page.keyboard.press("2");
  await page.keyboard.press("2");
  await check(page, 300);
  await reload(page, 300);
  expect(await music(page)).toEqual([]);
  await page.keyboard.press("3");
  await check(page, 300);
  await page.keyboard.press("1");
  await check(page, 300, gain);
  await checkSong(page, "blueBonus");
  expect(await music(page)).toHaveLength(1);

  await reload(page, 350);
  await forceNext(page, "common");
  await pull(page);
  await check(page, 350);
  for (const key of "312") await page.keyboard.press(key);
  await expect(page.locator('#judgeView[data-step="result"]')).toHaveCount(0);
  await score(page, "bell");
  await pull(page);
  await check(page, 350, "bell", win);
  expect(await read(page)).toMatchObject({
    amount: null,
    amountResult: { kind: "blue", value: 350, last: 0 },
    bonusProgress: { games: 8, paid: 15 },
    left: 350,
  });
  await page.keyboard.press("2");
  await check(page, 350, "bell", win);
  await reload(page, 350);
  expect(await music(page)).toEqual([]);
  await forceNext(page, "miss");
  await pull(page);
  for (const key of "213") await page.keyboard.press(key);
  expect(await read(page)).toMatchObject({
    bonusType: "blue",
    amountResult: null,
    bonusProgress: { games: 9, paid: 15 },
  });
  await checkSong(page, "blueBonus");
  expect(await music(page)).toHaveLength(1);
  await score(page);
});

test("消音中の加算音は後追いせず、解除後のMAX BETで確定音が鳴る", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await prepare(page, "300", 0.98);
  await page.goto("/");
  await ready(page);
  await forceNext(page, "replay");
  await page.click("#sound");
  await pull(page);
  for (const key of "132") await page.keyboard.press(key);
  await check(page, 300);
  await page.click("#sound");
  await check(page, 300);
  await pull(page);
  await check(page, 400);
  for (const key of "132") await page.keyboard.press(key);
  await score(page);
  await pull(page);
  await check(page, 400, win);
});

test("単体HTMLは青7の曲、第三停止の加算音、確定音を分ける", async ({
  page,
  context,
}) => {
  await context.setOffline(true);
  await page.addInitScript(listen);
  await prepare(page, "ready", 0.01);
  await page.goto(pathToFileURL("standalone/melslot.html").href);
  await ready(page);
  const panel = page.locator("#lowerPanel");
  await expect(panel).toHaveAttribute("data-action", "judge");
  await pull(page);
  await expect(page.locator(".judge-title")).toHaveText("SKY BONUS");
  await checkSong(page, "blueBonus");
  const first = await music(page);
  await score(page);
  await page.evaluate(() => {
    Math.random = () => 0.98;
  });
  const played: string[] = [];
  for (const base of [0, 50, 100, 150, 200, 250, 300]) {
    await expect(panel).toHaveAttribute("data-action", "start");
    await page.keyboard.press("b");
    await expect(panel).toHaveAttribute("data-action", "start");
    await score(page, ...played);
    await pull(page);
    await check(page, base, ...played);
    for (const [index, reel] of [0, 2, 1].entries()) {
      const button = page.locator(".stops button").nth(reel);
      await button.click();
      await expect(button).toBeDisabled();
      await expect(page.locator(".reel.spinning")).toHaveCount(2 - index);
      if (index === 2 && base === 300) {
        await score(page, ...played);
        await page.keyboard.press("b");
        played.push(win);
      } else if (index === 2) played.push(gain);
      await check(page, base, ...played);
    }
  }
  expect((await read(page)).amountResult?.value).toBe(300);
  expect(await music(page)).toEqual(first);
});

test("青7は終了後のMAX BETで確定音が鳴り、次レバーと再読込では繰り返さない", async ({
  page,
}) => {
  const epoch = Date.UTC(2026, 1, 1);
  await page.clock.install({ time: epoch });
  await page.clock.pauseAt(epoch + 60000);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await prepare(page, "300", 0.98, "all");
  await page.goto("/");
  await ready(page);
  await pull(page);
  await check(page, 300);
  const before = (await playLog(page)).length;
  for (const [index, reel] of ["2", "1", "3"].entries()) {
    await page.keyboard.press(reel);
    if (index === 2) await score(page);
    else await check(page, 300);
    const strikes = (await playLog(page))
      .slice(before)
      .map(({ key }) => key)
      .filter((key) => key === "session" || key === "reelStop");
    expect(strikes).toEqual(Array<string>(index + 1).fill("session"));
  }
  await expect(page.locator("#judgeView")).toHaveAttribute(
    "data-step",
    "amount",
  );
  await pull(page);
  await check(page, 300, win);
  await expect(page.locator(".judge-cue")).toBeHidden();
  await page.clock.runFor(travelMs);
  await score(page, win);
  await reload(page, 300);
  await pull(page);
  await expect(page.locator("#judgeView")).toBeHidden();
  await score(page);
});
