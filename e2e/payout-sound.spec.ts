import type { Page } from "@playwright/test";
import { observeTakes, playLog } from "./takes.ts";
import { rewardCues } from "../src/sample-bank.ts";
import { period, stopCount } from "../src/engine/reels.ts";
import type { GameState } from "../src/engine/types.ts";
import { expectChimes, observeChimes, readyChimes } from "./chimes.ts";
import { initial } from "../src/engine/game.ts";
import { enterBonus } from "./bonus-entry.ts";
import { forceNext } from "./debug.ts";
import { expect, test } from "./fixtures.ts";

const game = (page: Page): Promise<GameState> =>
  page.evaluate(() => JSON.parse(localStorage.getItem("melslot.v2")!).s);

async function pull(page: Page, flag: string) {
  await forceNext(page, flag);
  await page.click("#lowerPanel");
}

async function press(page: Page, keys = "123") {
  for (const key of keys) await page.keyboard.press(key);
}

async function reload(page: Page) {
  await page.reload();
  await readyChimes(page);
  await expectChimes(page);
}

// Cross-check decoded lengths against the actual bank buffers and gains.
async function rewards(page: Page) {
  return (await playLog(page))
    .map(({ key }) => key)
    .filter((key) => rewardCues.some((cue) => cue === key));
}

test.beforeEach(async ({ page }) => {
  await observeTakes(page);
  await page.addInitScript(observeChimes);
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  // The reduced-motion setting chooses an ideal stop for the two aimed roles.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await readyChimes(page);
});

test("実入賞の第3停止だけで役別の音が鳴り、途中・払出後の復元で重複しない", async ({
  page,
}) => {
  const sounds: string[] = [];
  for (const [flag, role, pay] of [
    ["cherry", "cherry", 2],
    ["melon", "melon", 5],
    ["common", "bell", 15],
    ["bell", "bell", 15],
    ["chance", "chance", 1],
    ["middleCherry", "middleCherry", 2],
  ] as const) {
    await pull(page, flag);
    await press(page, "223");
    await expectChimes(page, ...sounds);
    if (flag === "cherry") await reload(page);
    await press(page, "11");
    expect(await game(page)).toMatchObject({ pay, lastRole: role });
    if (flag === "common") expect((await game(page)).common).toBe(true);
    if (role === "cherry" || role === "melon" || role === "bell")
      sounds.push(role);
    await expectChimes(page, ...sounds);
  }
  expect(await rewards(page)).toEqual(sounds);
  await reload(page);
  await page.click("#menu");
  await page.click("#ok");
  await expectChimes(page);
});

for (const role of ["cherry", "melon"]) {
  test(role + "の取りこぼしでは払い出しも入賞音もない", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await pull(page, role);
    expect((await game(page)).spin?.role).toBe(role);
    // Left starts at index 6. At t=0 it can still slide two cells and hit
    // melon. Stop the other two right on their targets, then leave only
    // the left at index 11, beyond the four-cell pull for either prize.
    // Seek and tap synchronously so a delayed frame cannot move the aim.
    await page.locator(".reel").evaluateAll((reels, cellMs) => {
      for (const [index, cells] of [
        [1, 6.5],
        [2, 8.5],
        [0, 15.5],
      ]) {
        const reel = reels[index];
        if (!(reel instanceof HTMLElement)) throw Error("No reel");
        const motion = reel.firstElementChild!.getAnimations()[0];
        motion.pause();
        motion.currentTime = cells * cellMs;
        reel.click();
      }
    }, period / stopCount);
    expect(await game(page)).toMatchObject({
      pay: 0,
      lastRole: "miss",
      positions: role === "melon" ? [10, 14, 2] : [15, 10, 5],
    });
    await expectChimes(page);
  });
}

test("押し順ミスは無音。15枚のナビ成功と順不問の共通ベルは1回ずつ鳴る", async ({
  page,
}) => {
  // Begin on the decided seven. Its first paid game can navigate.
  await page.evaluate(
    (s) => {
      const saved = JSON.parse(localStorage.getItem("melslot.v2") ?? "{}");
      localStorage.setItem(
        "melslot.v2",
        JSON.stringify({ levels: {}, sound: true, ...saved, s }),
      );
    },
    enterBonus(initial(), "bonus"),
  );
  await reload(page);
  await pull(page, "bell");
  expect((await game(page)).spin?.nav).toEqual([2, 1, 0]);
  await press(page);
  expect(await game(page)).toMatchObject({ pay: 0, lastRole: "miss" });
  await expectChimes(page);
  await pull(page, "bell");
  expect((await game(page)).spin?.nav).toEqual([2, 1, 0]);
  await press(page, "32");
  await expectChimes(page);
  await press(page, "1");
  expect(await game(page)).toMatchObject({ pay: 15, lastRole: "bell" });
  await expectChimes(page, "bell");
  await pull(page, "common");
  expect((await game(page)).spin).toMatchObject({ nav: null, common: true });
  await press(page, "213");
  expect(await game(page)).toMatchObject({ pay: 15, common: true });
  await expectChimes(page, "bell", "bell");
});

test("青・緑・赤は新しいマスが灯る第3停止だけ。白、前半の再表示、復元は無音", async ({
  page,
}) => {
  await pull(page, "practice16");
  await press(page);
  const sounds: string[] = [];
  for (const [role, color] of [
    ["skillUp", "blue"],
    ["fullCombo", "green"],
    ["excellent", "red"],
  ]) {
    await pull(page, role);
    await press(page, "31");
    await expectChimes(page, ...sounds);
    await press(page, "2");
    await expect(
      page.locator("#practiceRail > span").nth(sounds.length),
    ).toHaveAttribute("data-color", color);
    sounds.push(role);
    await expectChimes(page, ...sounds);
  }
  expect(await rewards(page)).toEqual(sounds);
  await reload(page);
  await page.evaluate(() => {
    Math.random = () => 0.35;
  });
  for (let g = 4; g <= 8; g++) {
    await page.keyboard.press("Space");
    await press(page);
    await expectChimes(page);
  }
  const previous = page.locator("#practicePrevious span");
  await expect(previous).toHaveCount(8);
  await expect(previous.first()).toHaveAttribute("data-color", "blue");
  await expect(previous.last()).toHaveAttribute("data-color", "white");
  await pull(page, "fullCombo");
  await press(page, "21");
  await reload(page);
  await press(page, "3");
  await expect(page.locator("#practiceRail > span").first()).toHaveAttribute(
    "data-color",
    "green",
  );
  await expectChimes(page, "fullCombo");
  await page.evaluate(() => {
    Math.random = () => 0.35;
  });
  for (let g = 10; g <= 16; g++) {
    await page.keyboard.press("Space");
    await press(page);
  }
  await expect(page.locator("#count")).toHaveText("16 / 16 G");
  await expect(page.locator("#practiceRail span").last()).toHaveAttribute(
    "data-color",
    "white",
  );
  await expectChimes(page, "fullCombo");
});

test("消音とSEゼロでは実入賞も練習の点灯も無音で、解除時に後追いしない", async ({
  page,
}) => {
  await page.click("#sound");
  await pull(page, "melon");
  await press(page);
  expect((await game(page)).pay).toBe(5);
  await page.click("#sound");
  await page.click("#menu");
  await page.fill("#fx", "0");
  await page.click("#ok");
  for (const flag of ["bell", "cherry", "practice16", "excellent"]) {
    await pull(page, flag);
    await press(page);
  }
  await expect(page.locator('#practiceRail [data-color="red"]')).toHaveCount(1);
  await page.click("#menu");
  await page.fill("#fx", "60");
  await page.click("#ok");
  await expectChimes(page);
  await pull(page, "skillUp");
  await press(page);
  await expectChimes(page, "skillUp");
});
