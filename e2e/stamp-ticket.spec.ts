import type { Page } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import { expect, test } from "./fixtures.ts";

async function load(page: Page, options: Partial<GameState>) {
  await page.evaluate(
    (s) => {
      window.testSave.setItem(
        "melslot.v3",
        JSON.stringify({ s, sound: false, levels: {} }),
      );
    },
    { ...initial(), since: 60, games: 60, ...options },
  );
  await page.reload();
}

const saved = (page: Page): Promise<GameState> =>
  page.evaluate(() => JSON.parse(window.testSave.getItem("melslot.v3")!).s);

async function turn(page: Page, roll = 0.98) {
  await page.evaluate((n) => {
    Math.random = () => n;
  }, roll);
  await page.keyboard.press("Space");
  await page.keyboard.press("1");
  await page.keyboard.press("3");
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

const notice = (page: Page) => page.locator(".stamp-award");

// Timers wait for runFor. Only the lever's own timers are faked.
async function pauseClock(page: Page) {
  const now = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
}

// The settled count is shown hidden under the dissolve, then announced.
async function arrival(page: Page) {
  return page.locator("#stamp").evaluate((card) => {
    const [motion] = card.getAnimations();
    // Hold the real-time motion so later checks see the announcement.
    motion?.pause();
    const timing = motion?.effect?.getTiming();
    const effect = motion?.effect;
    const frames =
      effect instanceof KeyframeEffect ? effect.getKeyframes() : undefined;
    return {
      count: card.getAnimations().length,
      delay: timing?.delay,
      duration: timing?.duration,
      first: frames?.[0].opacity,
      // Firefox and WebKit shorten translate(0px, 0px) to translate(0px).
      last: String(frames?.at(-1)?.transform).replace(
        /translate\(0px\)/,
        "translate(0px, 0px)",
      ),
    };
  });
}

test("楽曲失敗中はカードを伏せ、次レバーの通常画面復帰後に獲得を告知して上部へ収める", async ({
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
  await page.evaluate(() => {
    Math.random = () => 0.1;
  });
  await page.click("#lowerPanel");
  const failure = page.locator("#failure");
  await expect(failure).toHaveText("もう一歩…あのフレーズ、もう一度やろう。");
  await expect(page.locator("#practiceResult")).toBeHidden();
  await expect(ticket).toBeEmpty();
  await expect(notice(page)).toHaveCount(0);
  // Not even hidden text hints at the card before the next lever.
  expect(await page.evaluate(() => document.body.textContent)).not.toMatch(
    /スタンプ開始|追加抽選|リプレイ12回/,
  );
  await page.keyboard.press("3");
  await page.keyboard.press("1");
  expect(await lastStop(page)).toEqual([]);
  await expect(ticket).toBeEmpty();
  // The replay already counts while the card is still hidden.
  expect(await saved(page)).toMatchObject({
    stamps: 1,
    replay: true,
    pay: 0,
    totalIn: 6,
  });
  await page.reload();
  await expect(failure).toBeVisible();
  await expect(ticket).toBeEmpty();
  await expect(page.locator(".lcd")).not.toContainText(/スタンプ|リプレイ12回/);
  // Not even hidden text hints at the card before the next lever.
  expect(await page.evaluate(() => document.body.textContent)).not.toMatch(
    /スタンプ開始|追加抽選|リプレイ12回/,
  );

  await pauseClock(page);
  await page.evaluate(() => {
    Math.random = () => 0.21;
  });
  await page.click("#lowerPanel");
  await expect(failure).toHaveCount(0);
  await expect(page.locator(".scene-cut")).toHaveCount(1);
  // The settled count waits, invisible, until the old frame has gone.
  await check(page, 1);
  await expect(ticket).toHaveAttribute("data-pending", "");
  await expect(ticket).toHaveCSS("opacity", "0");
  await expect(notice(page)).toHaveCount(0);
  await page.clock.runFor(379);
  await expect(page.locator(".scene-cut")).toHaveCount(1);
  await expect(notice(page)).toHaveCount(0);
  await page.clock.runFor(1);
  expect(await arrival(page)).toEqual({
    count: 1,
    delay: 400,
    duration: 1630,
    first: "0",
    last: "translate(0px, 0px) rotate(0deg) scale(1)",
  });
  await expect(page.locator(".scene-cut")).toHaveCount(0);
  await expect(notice(page)).toHaveCount(1);
  await expect(notice(page).locator("b")).toHaveText("スタンプカード獲得！");
  await expect(notice(page).locator("small")).toHaveText(
    "リプレイ12回でチャンス！？",
  );
  await expect(notice(page)).not.toContainText("追加抽選");
  await expect(notice(page)).toHaveCSS("pointer-events", "none");
  await expect(ticket).toHaveAttribute("data-arriving", "");
  await expect(ticket).not.toHaveAttribute("data-pending");
  await check(page, 1);
  // Filing ends the announcement and leaves the ordinary counter.
  await ticket.evaluate((card) => card.getAnimations()[0].finish());
  await expect(notice(page)).toHaveCount(0);
  await expect(ticket).not.toHaveAttribute("data-arriving");
  await check(page, 1);
  await page.keyboard.press("3");
  await page.keyboard.press("1");
  expect(await lastStop(page)).toEqual([]);
  expect(await saved(page)).toMatchObject({
    lastRole: "miss",
    pay: 1,
    totalIn: 6,
    stamps: 1,
  });
  await check(page, 1);
  await page.click("#lowerPanel");
  await page.clock.runFor(1000);
  await expect(notice(page)).toHaveCount(0);
  expect(await arrival(page)).toMatchObject({ count: 0 });
});

test("空のカードも同じ順で告知し、早い停止では即座に通常位置へ戻して次回へ持ち越さない", async ({
  page,
}) => {
  await load(page, { cue: { left: 1, track: "drum", prize: "", card: true } });
  const ticket = page.locator("#stamp");
  await turn(page);
  await lastStop(page);
  await page.click("#lowerPanel");
  for (const key of "312") await page.keyboard.press(key);
  await expect(page.locator("#failure")).toBeVisible();
  await expect(ticket).toBeEmpty();
  await pauseClock(page);
  await page.click("#lowerPanel");
  await check(page, 0);
  await expect(ticket).toHaveCSS("opacity", "0");
  await page.clock.runFor(380);
  expect(await arrival(page)).toMatchObject({ count: 1 });
  await expect(notice(page)).toHaveCount(1);
  await page.keyboard.press("1");
  await expect(page.locator(".spinning")).toHaveCount(2);
  await expect(notice(page)).toHaveCount(0);
  await expect(ticket).not.toHaveAttribute("data-arriving");
  await expect(ticket).toHaveCSS("opacity", "1");
  expect(await arrival(page)).toMatchObject({ count: 0 });
  await check(page, 0);
  await page.keyboard.press("3");
  await lastStop(page);
  await expect(page.locator(".spinning")).toHaveCount(0);
  await page.click("#lowerPanel");
  await expect(page.locator(".spinning")).toHaveCount(3);
  await page.clock.runFor(1000);
  await expect(notice(page)).toHaveCount(0);
  await expect(ticket).not.toHaveAttribute("data-pending");
  await check(page, 0);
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

test("未所持時は空、夜の公園では会話・場面名・回転数の間に収まる", async ({
  page,
}) => {
  await load(page, {});
  await turn(page, 0.1);
  expect(await lastStop(page)).toEqual([]);
  await expect(page.locator("#stamp")).toBeEmpty();
  await load(page, { stamps: 9, at: 1, since: 100, games: 100 });
  await turn(page, 0.1);
  await check(page, 9);
  await lastStop(page);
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
  await lastStop(page);
  await check(page, 11);
});
