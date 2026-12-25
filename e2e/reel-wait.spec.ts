import type { Page } from "@playwright/test";
import { waitKey } from "../src/debug/wait.ts";
import { period } from "../src/engine/reels.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import { wager } from "../src/engine/medals.ts";
import type { Cue } from "../src/sample-bank.ts";
import { reelWait } from "../src/reel-wait.ts";
import { enterBonus } from "./bonus-entry.ts";
import { choose, chosen, forceNext, openDebug, pressScene } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { productionURL } from "./ports.ts";
import { flowerUnlock } from "./reveal-times.ts";
import { savedGame, seedSave } from "./save.ts";
import { observeTakes, playLog, readyTakes } from "./takes.ts";

declare global {
  interface Window {
    tones: number;
  }
}

const spinning = (page: Page) => page.locator(".spinning");
const free = (page: Page) => page.locator(".stops button:enabled");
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

// The sound of the starting reels is made of two notes. Nothing else in these
// games plays one.
async function listenForStart(page: Page) {
  await observeTakes(page);
  await page.addInitScript(() => {
    window.tones = 0;
    const notes = OscillatorNode.prototype;
    notes.start = new Proxy(Reflect.get(notes, "start"), {
      apply(fn, node: OscillatorNode, args: number[]) {
        window.tones++;
        return Reflect.apply(fn, node, args);
      },
    });
  });
}
const starts = async (page: Page) =>
  (await page.evaluate(() => window.tones)) / 2;
const takes = async (page: Page, cue: Cue) =>
  (await playLog(page)).filter(({ key }) => key === cue);

test("レバーは1回で受け付けて抽選し、前の回転開始から4.1秒でリールが回る", async ({
  page,
}) => {
  await setup(page, reelWait);
  await pull(page);
  await expect(spinning(page)).toHaveCount(3);
  await page.clock.runFor(500);
  await stopAll(page);
  await page.clock.runFor(500);

  const before = await savedGame(page);
  await pull(page);
  const panel = page.locator("#lowerPanel");
  await expect(panel).toHaveAttribute("data-action", "wait");
  const drawn = await savedGame(page);
  expect(drawn.spin?.stopped).toEqual([]);
  expect(drawn.coins).toBe(before.coins - wager);
  await expect(page.locator("#coins")).toHaveText(String(drawn.coins));
  // Neither another lever, a bet nor a stop is kept for the start.
  await pull(page);
  await page.keyboard.press("b");
  await page.keyboard.press("1");
  await page.clock.runFor(reelWait - 1001);
  await expect(spinning(page)).toHaveCount(0);
  await expect(free(page)).toHaveCount(0);
  await page.clock.runFor(1);
  await expect(spinning(page)).toHaveCount(3);
  await expect(free(page)).toHaveCount(3);
  await expect(panel).toHaveAttribute("data-action", "stop");
  expect(await savedGame(page)).toEqual(drawn);

  // A game that took longer starts at once.
  await page.clock.runFor(reelWait);
  await stopAll(page);
  await pull(page);
  await expect(spinning(page)).toHaveCount(3);
});

for (const [name, flag, cue] of [
  ["押し順ナビ", "bell", "navLever"],
  ["びっくりナビ", "cherry", "rareNav"],
] as const)
  test(
    name +
      "はウェイト中でもレバーで出て、始動音と停止ボタンはリールの回転に合わせる",
    async ({ page }) => {
      const s = initial();
      enterBonus(s, "bonus");
      // The opening of the bonus has a sound of its own.
      expect(start(s, "common", () => 0.92)).toBe(true);
      for (const i of [0, 1, 2]) expect(stop(s, i)).toBe(true);
      await listenForStart(page);
      await seedSave(page, { s, sound: true }, 0.92);
      await setup(page, reelWait);
      await readyTakes(page);
      const nav = page.locator("#bonusOrder");
      const book = async () => {
        if (cue === "rareNav") await pressScene(page, "rare-navigation");
        await forceNext(page, flag);
      };
      // The cue of a lever stands for the reels that start with it.
      await book();
      await pull(page);
      await expect(nav).toBeVisible();
      await expect(spinning(page)).toHaveCount(3);
      expect(await takes(page, cue)).toHaveLength(1);
      expect(await takes(page, "waitTone")).toEqual([]);
      expect(await starts(page)).toBe(0);
      await stopAll(page);

      await book();
      const before = await starts(page);
      await pull(page);
      await expect(nav).toBeVisible();
      await expect(nav.locator("span:not([hidden])")).toHaveCount(3);
      expect(await takes(page, cue)).toHaveLength(2);
      await page.clock.runFor(reelWait - 1);
      await expect(spinning(page)).toHaveCount(0);
      await expect(free(page)).toHaveCount(0);
      expect(await starts(page)).toBe(before);
      const [sounding] = await takes(page, "waitTone");
      expect(sounding.stop).toBeUndefined();
      await page.clock.runFor(1);
      await expect(spinning(page)).toHaveCount(3);
      await expect(free(page)).toHaveCount(3);
      await expect(nav).toBeVisible();
      expect(await starts(page)).toBe(before + 1);
      const waits = await takes(page, "waitTone");
      expect(waits).toHaveLength(1);
      expect(waits[0].stop).toBeDefined();
      expect(await takes(page, cue)).toHaveLength(2);
    },
  );

test("逆回転はウェイト中でも始まり、図柄を揃えて見せた後はリールが1本ずつ回り始める", async ({
  page,
}) => {
  await listenForStart(page);
  await page.addInitScript(() => {
    const random = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = (values) => {
      if (!(values instanceof Uint16Array)) return random(values);
      values.set([2 ** 15, 0, 2 ** 14]);
      return values;
    };
  });
  await setup(page, reelWait);
  await readyTakes(page);
  await forceNext(page, "cz");
  await pull(page);
  await stopAll(page);
  await expect(page.locator("#suspense")).toBeVisible();
  const before = await starts(page);
  await pull(page);
  const frame = page.locator(".frame");
  await expect(frame).toHaveAttribute("data-reveal", "align");
  await page.clock.runFor(flowerUnlock - 1);
  await expect(frame).toHaveAttribute("data-reveal", "release");
  await expect(spinning(page)).toHaveCount(0);
  expect(await starts(page)).toBe(before);
  await page.clock.runFor(1);
  await expect(frame).not.toHaveAttribute("data-reveal");
  const reels = page.locator(".reel");
  await expect(spinning(page)).toHaveCount(1);
  await expect(reels.nth(1)).toHaveClass(/spinning/);
  expect(await starts(page)).toBe(before + 1);
  // No reel stops before all three are turning.
  await page.keyboard.press("2");
  await expect(free(page)).toHaveCount(0);
  await page.clock.runFor(period / 4 + 1);
  await expect(spinning(page)).toHaveCount(2);
  await expect(reels.nth(2)).toHaveClass(/spinning/);
  await expect(free(page)).toHaveCount(0);
  await page.clock.runFor(period / 4);
  await expect(spinning(page)).toHaveCount(3);
  await expect(free(page)).toHaveCount(3);
  expect(await starts(page)).toBe(before + 1);
  expect(await takes(page, "waitTone")).toEqual([]);
  await stopAll(page);
});

test("ウェイト中にメニューを開くか再読み込みしても、抽選を変えずにリールが回る", async ({
  page,
}) => {
  await listenForStart(page);
  await setup(page, reelWait);
  await readyTakes(page);
  await pull(page);
  expect(await starts(page)).toBe(1);
  await stopAll(page);
  await pull(page);
  const held = await savedGame(page);
  expect(await takes(page, "waitTone")).toHaveLength(1);
  await page.click("#menu");
  const [hushed] = await takes(page, "waitTone");
  expect(hushed.stop).toBeDefined();
  await page.clock.runFor(reelWait);
  await page.click("#ok");
  await expect(spinning(page)).toHaveCount(3);
  await expect(free(page)).toHaveCount(3);
  expect(await savedGame(page)).toEqual(held);
  // The reels started behind the menu.
  expect(await starts(page)).toBe(1);

  await stopAll(page);
  await pull(page);
  await expect(spinning(page)).toHaveCount(0);
  const { spin } = await savedGame(page);
  await page.clock.resume();
  await page.reload();
  await expect(spinning(page)).toHaveCount(3);
  expect((await savedGame(page)).spin).toEqual(spin);
  expect(await starts(page)).toBe(0);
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
