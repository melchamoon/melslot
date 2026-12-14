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
const gain = "blueGain";
const win = "hotCut";

// Build both checkpoints with played games. A reload must resume the most
// recent real input, never reapply the original checkpoint or its sound.
async function prepare(
  page: Page,
  at: "ready" | "300",
  roll: number,
  movies: GameState["moviesMode"] = "off",
) {
  const s = initial();
  s.moviesMode = movies;
  function spin(flag: "judge" | "miss" | "", r: number) {
    expect(start(s, flag, () => r)).toBe(true);
    for (const i of [0, 1, 2]) expect(stop(s, i)).toBe(true);
  }
  for (const flag of ["judge", "miss", "miss"] as const) spin(flag, 0.98);
  expect(s.judge?.step).toBe("ready");
  if (at === "300") {
    expect(decideJudge(s, () => 0.01)).toBe(true);
    spin("", 0.98); // 4 × 50
    spin("", 0.48); // 4 × 25
    expect(s.amount).toMatchObject({ kind: "blue", value: 300, step: 4 });
    expect(s.bonusProgress?.games).toBe(2);
  } else s.manualBet = true;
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
  await expectChimes(page, ...sounds.filter((k) => k !== win));
  const accents = (await playLog(page)).filter(
    ({ key }) => key === gain || key === win,
  );
  expect(accents.map(({ key }) => key)).toEqual(
    sounds.filter((k) => k === gain || k === win),
  );
  for (const item of accents)
    expect(item.gain).toBeCloseTo(expectedGain(item.key), 5);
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

test("青7は300枚後も共通ベルで継続。4加算・入賞・最終停止が鳴り、無効入力と復元は無音", async ({
  page,
}) => {
  await page.addInitScript(listen);
  await prepare(page, "300", 0.01);
  await page.goto("/");
  await ready(page);
  await check(page, 300);
  await forceNext(page, "common");
  await pull(page);
  await check(page, 305, gain);
  await page.keyboard.press("2");
  await check(page, 310, gain, gain);
  await page.keyboard.press("2");
  await check(page, 310, gain, gain);
  await reload(page, 310);
  expect(await music(page)).toEqual([]);
  await page.keyboard.press("2");
  await check(page, 310);
  await page.keyboard.press("3");
  await check(page, 315, gain);
  await page.keyboard.press("1");
  await check(page, 320, gain, gain, "bell");
  await checkSong(page, "blueBonus");
  expect(await music(page)).toHaveLength(1);
  expect(await read(page)).toMatchObject({
    amount: { kind: "blue", step: 4, done: false, value: 320 },
    amountResult: null,
    bonusProgress: { games: 3, paid: 15 },
    common: true,
    pay: 15,
  });
  await reload(page, 320);
  await page.evaluate(() => {
    Math.random = () => 0.98;
  });
  await pull(page);
  await check(page, 370, gain);
  await page.keyboard.press("3");
  await check(page, 420, gain, gain);
  await page.keyboard.press("1");
  await check(page, 470, gain, gain, gain);
  await page.keyboard.press("2");
  await check(page, 520, gain, gain, gain, gain, win);
  expect(await read(page)).toMatchObject({
    amount: null,
    amountResult: { kind: "blue", value: 520, last: 50 },
    bonusProgress: { games: 4, paid: 15 },
    left: 520,
  });
  await page.keyboard.press("2");
  await check(page, 520, gain, gain, gain, gain, win);
  await reload(page, 520);
  expect(await music(page)).toEqual([]);
  await forceNext(page, "miss");
  await pull(page);
  for (const key of "213") await page.keyboard.press(key);
  expect(await read(page)).toMatchObject({
    bonusType: "blue",
    amount: null,
    amountResult: null,
    // The four blue amount rounds count towards the live result.
    bonusProgress: { games: 5, paid: 15 },
  });
  await checkSong(page, "blueBonus");
  expect(await music(page)).toHaveLength(1);
  await score(page);
});

test("消音・SEゼロの青7加算は後追いせず、解除後の新しい加算から1回鳴る", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await prepare(page, "300", 0.98);
  await page.goto("/");
  await ready(page);
  await page.click("#sound");
  await pull(page);
  await check(page, 350);
  await page.keyboard.press("1");
  await check(page, 400);
  await page.click("#sound");
  await check(page, 400);
  await page.click("#menu");
  await page.fill("#fx", "0");
  await page.click("#ok");
  await page.keyboard.press("3");
  await check(page, 450);
  await page.click("#menu");
  await page.fill("#fx", "60");
  await page.click("#ok");
  await check(page, 450);
  await page.keyboard.press("2");
  await check(page, 500, gain, win);
  expect((await read(page)).amountResult?.last).toBe(50);
});

test("単体HTMLは青7の曲と4加算・最終決定の音を分け、手動BETで鳴らし直さない", async ({
  page,
  context,
}) => {
  await context.setOffline(true);
  await page.addInitScript(listen);
  await prepare(page, "ready", 0.01);
  await page.goto(pathToFileURL("standalone/melslot.html").href);
  await ready(page);
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "judge",
  );
  await pull(page);
  await expect(page.locator(".judge-title")).toHaveText("SKY HIGH BONUS");
  await checkSong(page, "blueBonus");
  const first = await music(page);
  await score(page);
  await page.evaluate(() => {
    Math.random = () => 0.98;
  });
  // Verify each real stop separately, including a non-sequential order.
  // Other blue tests still cover the keyboard, repeats and invalid inputs.
  const panel = page.locator("#lowerPanel");
  const played: string[] = [];
  for (const base of [0, 200, 400]) {
    await expect(panel).toHaveAttribute("data-action", "bet");
    await pull(page);
    await expect(panel).toHaveAttribute("data-action", "lever");
    expect((await read(page)).bet).toBe(true);
    await score(page, ...played);

    await pull(page);
    await expect(page.locator(".reel.spinning")).toHaveCount(3);
    played.push(gain);
    await check(page, base + 50, ...played);
    for (const [index, reel] of [0, 2, 1].entries()) {
      const button = page.locator(".stops button").nth(reel);
      await button.click();
      await expect(button).toBeDisabled();
      await expect(page.locator(".reel.spinning")).toHaveCount(2 - index);
      const total = base + 100 + index * 50;
      played.push(gain);
      await check(page, total, ...played, ...(total === 600 ? [win] : []));
    }
  }
  expect((await read(page)).amountResult?.value).toBe(600);
  expect(await music(page)).toEqual(first);
});

const four = [gain, gain, gain, gain];
async function fullMotion(page: Page) {
  const epoch = Date.UTC(2026, 1, 1);
  await page.clock.install({ time: epoch });
  await page.clock.pauseAt(epoch + 60000);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await prepare(page, "300", 0.98, "all");
  await page.goto("/");
  await ready(page);
}
async function finalTurn(page: Page) {
  await pull(page);
  await check(page, 300, gain);
  for (const [index, key] of ["2", "1", "3"].entries()) {
    await page.keyboard.press(key);
    await check(page, 350 + index * 50, ...four.slice(0, index + 2));
  }
  expect((await read(page)).amountResult).toMatchObject({
    value: 500,
    last: 50,
  });
  await expect(page.locator(".judge-cue")).toBeHidden();
}

test("青7の確定音は最後の数字が届いた瞬間だけ。押し直しと再読込で繰り返さない", async ({
  page,
}) => {
  await fullMotion(page);
  await finalTurn(page);
  await page.clock.runFor(travelMs - 1);
  await check(page, 450, ...four);
  await page.clock.runFor(1);
  await check(page, 500, ...four, win);
  await expect(page.locator(".judge-cue")).toBeVisible();
  await expect(page.locator(".judge-cue")).toHaveText("枚数決定！");
  await page.keyboard.press("3");
  await page.clock.runFor(travelMs);
  await check(page, 500, ...four, win);
  await reload(page, 500);
  await page.clock.runFor(travelMs);
  await score(page);
});

test("最後の吸収より速い次レバーでも確定音を1度だけ鳴らし、消化を待たせない", async ({
  page,
}) => {
  await fullMotion(page);
  await finalTurn(page);
  await page.clock.runFor(80);
  await pull(page);
  await expect(page.locator("#judgeView")).toBeHidden();
  expect(await read(page)).toMatchObject({
    bonusType: "blue",
    spin: { stopped: [] },
    amountResult: null,
  });
  await score(page, ...four, win);
  await page.clock.runFor(travelMs);
  await score(page, ...four, win);
});

test("確定を待つ間の再読込・設定・消音から戻っても確定音が追いかけない", async ({
  page,
}) => {
  await fullMotion(page);
  const checkpoint = await page.evaluate(() =>
    localStorage.getItem("melslot.v2")!,
  );
  for (const action of ["reload", "menu", "mute"]) {
    if (action !== "reload") {
      await page.evaluate(
        (seed) => localStorage.setItem("melslot.v2", seed),
        checkpoint,
      );
      await page.reload();
      await ready(page);
    }
    await finalTurn(page);
    await page.clock.runFor(120);
    if (action === "reload") await reload(page, 500);
    else if (action === "menu") {
      await page.click("#menu");
      await page.click("#ok");
    } else {
      await page.click("#sound");
      await page.click("#sound");
    }
    await page.clock.runFor(travelMs);
    await check(page, 500, ...(action === "reload" ? [] : four));
  }
});
