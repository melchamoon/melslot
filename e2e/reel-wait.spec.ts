import type { Page } from "@playwright/test";
import { waitKey } from "../src/debug/wait.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import { wager } from "../src/engine/medals.ts";
import { reelWait } from "../src/reel-wait.ts";
import { enterBonus } from "./bonus-entry.ts";
import { choose, chosen, forceNext, openDebug } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { productionURL } from "./ports.ts";
import { savedGame, seedSave } from "./save.ts";
import { observeTakes, playLog, readyTakes } from "./takes.ts";

const spinning = (page: Page) => page.locator(".spinning");
const pull = (page: Page) => page.keyboard.press("Space");
async function stopAll(page: Page) {
  for (const key of "123") await page.keyboard.press(key);
  await expect(spinning(page)).toHaveCount(0);
}
async function setup(page: Page, wait: number, url = "/") {
  const epoch = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: epoch });
  await page.addInitScript(
    ([key, value]) => {
      localStorage.setItem(key, value);
      Math.random = () => 0.99;
    },
    [waitKey, String(wait)] as const,
  );
  await page.goto(url);
  await page.clock.pauseAt(epoch + 60_000);
}

test("レバーは1回で受け付け、前の回転開始から4.1秒で抽選してリールが回る", async ({
  page,
}) => {
  await setup(page, reelWait);
  await pull(page);
  await expect(spinning(page)).toHaveCount(3);
  await page.clock.runFor(500);
  await stopAll(page);
  await page.clock.runFor(500);

  const before = await savedGame(page);
  expect(before.spin).toBeNull();
  await pull(page);
  const panel = page.locator("#lowerPanel");
  await expect(panel).toHaveAttribute("data-action", "wait");
  // Neither another lever, a bet nor a stop is kept for the start.
  await pull(page);
  await page.keyboard.press("b");
  await page.keyboard.press("1");
  await page.clock.runFor(reelWait - 1001);
  await expect(spinning(page)).toHaveCount(0);
  await expect(page.getByLabel("左リール停止")).toBeDisabled();
  expect(await savedGame(page)).toEqual(before);
  await expect(page.locator("#coins")).toHaveText(String(before.coins));
  await page.clock.runFor(1);
  await expect(spinning(page)).toHaveCount(3);
  await expect(panel).toHaveAttribute("data-action", "stop");
  const drawn = await savedGame(page);
  expect(drawn.spin?.stopped).toEqual([]);
  expect(drawn.coins).toBe(before.coins - wager);
  await expect(page.locator("#coins")).toHaveText(String(drawn.coins));

  // A game that took longer starts at once.
  await page.clock.runFor(reelWait);
  await stopAll(page);
  await pull(page);
  await expect(spinning(page)).toHaveCount(3);
});

test("レバーの効果音とナビは、ウェイトが明けてリールが回る時に出る", async ({
  page,
}) => {
  const s = initial();
  enterBonus(s, "bonus");
  // The opening of the bonus has a sound of its own.
  expect(start(s, "common", () => 0.92)).toBe(true);
  for (const i of [0, 1, 2]) expect(stop(s, i)).toBe(true);
  await observeTakes(page);
  await seedSave(page, { s, sound: true }, 0.92);
  await setup(page, reelWait);
  await readyTakes(page);
  const chimes = async () =>
    (await playLog(page)).filter(({ key }) => key === "navLever").length;
  const nav = page.locator("#bonusOrder");
  await forceNext(page, "bell");
  await pull(page);
  await expect(nav).toBeVisible();
  expect(await chimes()).toBe(1);
  await stopAll(page);

  await forceNext(page, "bell");
  const heard = (await playLog(page)).length;
  await pull(page);
  await page.clock.runFor(reelWait - 1);
  await expect(nav).toBeHidden();
  expect(await playLog(page)).toHaveLength(heard);
  await page.clock.runFor(1);
  await expect(spinning(page)).toHaveCount(3);
  await expect(nav).toBeVisible();
  expect(await chimes()).toBe(2);
});

test("ウェイト中に再読み込みするかメニューを開くと、レバーを入れる前に戻る", async ({
  page,
}) => {
  await setup(page, reelWait);
  await pull(page);
  await stopAll(page);
  const before = await savedGame(page);
  const panel = page.locator("#lowerPanel");
  await pull(page);
  await expect(panel).toHaveAttribute("data-action", "wait");
  await page.click("#menu");
  await page.clock.runFor(reelWait);
  await page.click("#ok");
  await expect(panel).toHaveAttribute("data-action", "start");
  await expect(spinning(page)).toHaveCount(0);
  expect(await savedGame(page)).toEqual(before);

  await pull(page);
  await expect(spinning(page)).toHaveCount(3);
  await stopAll(page);
  const { coins } = await savedGame(page);
  await pull(page);
  await expect(panel).toHaveAttribute("data-action", "wait");
  await page.clock.resume();
  await page.reload();
  await expect(panel).toHaveAttribute("data-action", "start");
  await expect(spinning(page)).toHaveCount(0);
  expect(await savedGame(page)).toMatchObject({ coins, spin: null });
});

test("デバッグで短縮とカットを選べ、選択は再読み込み後も残る", async ({
  page,
}) => {
  // The shared fixture starts with the wait cut.
  const epoch = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: epoch });
  await page.goto("/");
  await openDebug(page, "run");
  await expect(chosen(page, "reelWait")).toHaveValue("0");
  await choose(page, "reelWait", 1000);
  await page.reload();
  await openDebug(page, "run");
  await expect(chosen(page, "reelWait")).toHaveValue("1000");
  await page.keyboard.press("Escape");
  await page.clock.pauseAt(epoch + 120_000);
  await pull(page);
  await stopAll(page);
  await pull(page);
  await page.clock.runFor(999);
  await expect(spinning(page)).toHaveCount(0);
  await page.clock.runFor(1);
  await expect(spinning(page)).toHaveCount(3);
  await stopAll(page);

  await openDebug(page, "run");
  await choose(page, "reelWait", 0);
  await page.keyboard.press("Escape");
  await pull(page);
  await expect(spinning(page)).toHaveCount(3);
});

test("標準速度のオートはウェイトを待ち、2倍速以上では待たない", async ({
  page,
}) => {
  await setup(page, reelWait);
  const games = page.locator("#games");
  await openDebug(page, "run");
  await page.click("#auto");
  await page.clock.runFor(reelWait - 100);
  await expect(games).toHaveText("1");
  await expect(spinning(page)).toHaveCount(0);
  await page.clock.runFor(1500);
  await expect(games).toHaveText("2");
  await openDebug(page, "run");
  await choose(page, "autoSpeed", 2);
  // The lever that is already waiting still keeps its distance.
  await page.clock.runFor(2 * reelWait);
  expect(Number(await games.textContent())).toBeGreaterThan(8);
});

test("本番ではデバッグの設定に関係なく4.1秒のウェイトがかかる", async ({
  page,
}) => {
  await setup(page, 0, productionURL);
  await pull(page);
  await stopAll(page);
  await pull(page);
  await page.clock.runFor(reelWait - 1);
  await expect(spinning(page)).toHaveCount(0);
  await page.clock.runFor(1);
  await expect(spinning(page)).toHaveCount(3);
});
