import type { Page } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import { expect, test } from "./fixtures.ts";

async function load(page: Page, options: Partial<GameState>) {
  await page.evaluate(
    (s) => {
      localStorage.setItem(
        "melslot.v2",
        JSON.stringify({ s, sound: false, levels: {} }),
      );
    },
    { ...initial(), since: 60, games: 60, ...options },
  );
  await page.reload();
}

const saved = (page: Page): Promise<GameState> =>
  page.evaluate(() => JSON.parse(localStorage.getItem("melslot.v2")!).s);

async function turn(page: Page, roll = 0.98) {
  await page.evaluate((n) => {
    Math.random = () => n;
  }, roll);
  await page.keyboard.press("Space");
  await page.keyboard.press("3");
  await page.keyboard.press("1");
}

// Read the ink impression in the same task as the last input. A slow CI
// worker must not miss it by waiting for another round trip.
async function lastStop(page: Page) {
  return page.evaluate(() => {
    document.querySelector<HTMLButtonElement>("#lowerPanel")!.click();
    return Array.from(document.querySelectorAll("#stamp i")).flatMap(
      (mark, index) => mark.getAnimations().map(() => index + 1),
    );
  });
}

async function check(page: Page, count: number) {
  const card = page.getByRole("meter", { name: "スタンプカード" });
  await expect(card).toBeVisible();
  await expect(card).toHaveAttribute("aria-valuenow", String(count));
  await expect(card.locator("b")).toHaveText(count + "/12");
  await expect(card.locator("i")).toHaveCount(12);
  await expect(card.locator("i[data-ink]")).toHaveCount(count);
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
});

test("MAX BETでカードを発行。次のゲームの第3停止で1個進み、復元で押し直さない", async ({
  page,
}) => {
  await load(page, { cue: { left: 1, track: "drum", prize: "", card: true } });
  const ticket = page.locator("#stamp");
  await turn(page);
  await expect(ticket).toBeEmpty();
  expect(await lastStop(page)).toEqual([]);
  await expect(page.locator("#suspense")).toBeVisible();
  await expect(ticket).toBeEmpty();
  await page.reload();
  await expect(ticket).toBeEmpty();
  const arrivals = await page.evaluate(() => {
    document.querySelector<HTMLButtonElement>("#lowerPanel")!.click();
    return document.querySelector("#stamp")!.getAnimations().length;
  });
  expect(arrivals).toBe(1);
  await expect(page.locator("#failure small")).toHaveText("スタンプ開始！");
  await expect(ticket.locator("small")).toHaveText("リプレイ12回で追加抽選");
  await check(page, 0);
  await page.reload();
  await check(page, 0);
  expect(await ticket.evaluate((el) => el.getAnimations().length)).toBe(0);
  await turn(page, 0.1);
  await expect(page.locator("#failure")).toHaveCount(0);
  await expect(ticket.locator("small")).toHaveCount(0);
  await check(page, 0);
  expect(await lastStop(page)).toEqual([1]);
  await check(page, 1);
  expect(await saved(page)).toMatchObject({
    stamps: 1,
    replay: true,
    pay: 0,
    totalIn: 6,
  });
  await page.reload();
  await check(page, 1);
  await expect(ticket.locator("small")).toHaveCount(0);
  expect(
    await ticket.evaluate((el) => el.getAnimations({ subtree: true }).length),
  ).toBe(0);
  await turn(page, 0.21);
  await expect(ticket.locator("small")).toHaveCount(0);
  await expect(page.locator("#failure")).toHaveCount(0);
  expect(await lastStop(page)).toEqual([]);
  expect(await saved(page)).toMatchObject({
    lastRole: "bell",
    totalIn: 6,
    stamps: 1,
  });
  await check(page, 1);
});

test("12個目のカードと練習への誘いを保ち、リプレイの次レバーで練習へ", async ({
  page,
}) => {
  await load(page, { stamps: 11 });
  await turn(page, 0.1);
  await check(page, 11);
  await page.reload();
  await check(page, 11);
  expect(await lastStop(page)).toEqual([12]);
  await check(page, 12);
  await expect(page.locator(".lcd > .lyric")).toHaveText("よし、練習いこう！");
  const s = await saved(page);
  expect(s).toMatchObject({ stamps: null, totalIn: 3, pay: 0, replay: true });
  expect(s.cue?.course?.target).toBe(8);
  await expect(page.locator("#practiceBoard")).toBeHidden();
  await page.click("#menu");
  await page.click("#ok");
  await check(page, 12);
  await page.keyboard.press("Space");
  await expect(page.locator("#stamp")).toBeEmpty();
  await expect(page.locator("#practiceBoard")).toBeVisible();
  expect(await saved(page)).toMatchObject({ stamps: null, totalIn: 3 });
});

test("未所持時は空、夜の公園では会話・場面名・回転数の間に収まり、軽減中は静かに更新", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await load(page, {});
  await turn(page, 0.1);
  expect(await lastStop(page)).toEqual([]);
  await expect(page.locator("#stamp")).toBeEmpty();
  await load(page, { stamps: 9, since: 100, games: 100 });
  await turn(page, 0.1);
  await check(page, 9);
  expect(await lastStop(page)).toEqual([]);
  await check(page, 10);
  await expect(page.locator("#stage")).toHaveText("夜の公園");
  await expect(page.locator(".lcd > .lyric")).not.toBeEmpty();
  const fits = await page.locator("#stamp").evaluate((el) => {
    const a = el.getBoundingClientRect();
    const bounds = (selector: string) =>
      document.querySelector(selector)!.getBoundingClientRect();
    return (
      a.left > bounds("#stage").right &&
      a.right < bounds("#count").left &&
      a.bottom < bounds(".lcd > .lyric").top &&
      el.scrollWidth <= el.clientWidth + 1
    );
  });
  expect(fits).toBe(true);
  await load(page, { stamps: 10 });
  await turn(page, 0.1);
  expect(await lastStop(page)).toEqual([]);
  await check(page, 11);
});
