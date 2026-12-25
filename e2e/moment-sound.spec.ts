import type { Page } from "@playwright/test";
import { initial, start, stop } from "../src/engine/game.ts";
import { momentCues } from "../src/sample-bank.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import { aimReel, followOrder } from "./aim-reel.ts";
import { forceNext } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { seedSave } from "./save.ts";
import { observeTakes, playLog, readyTakes } from "./takes.ts";

// Titles, stamps and stops that own a cue. Everything else on the same input,
// such as the plain stop or the payout of another role, is left out.
const moments: ReadonlySet<string> = new Set(
  momentCues.filter((key) => key !== "hotDialogue"),
);
const heard = async (page: Page) =>
  (await playLog(page)).filter(({ key }) => moments.has(key));
const names = async (page: Page) => (await heard(page)).map(({ key }) => key);

async function open(page: Page, state: Partial<GameState>, roll = 0.98) {
  const now = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  await observeTakes(page);
  await seedSave(
    page,
    { s: { ...initial(), ...state }, sound: true, levels: {} },
    roll,
  );
  await page.goto("/");
  await readyTakes(page);
  expect(await names(page)).toEqual([]);
}
async function lever(page: Page, flag: Flag) {
  await forceNext(page, flag);
  await page.keyboard.press("Space");
  await expect(page.locator(".spinning")).toHaveCount(3);
}
async function press(page: Page, keys: string) {
  for (const key of keys) await page.keyboard.press(key);
}
// Neither the settled screen nor a repaint may repeat what was heard.
async function restored(page: Page) {
  const before = await names(page);
  await page.click("#menu");
  await page.click("#ok");
  expect(await names(page)).toEqual(before);
  await page.reload();
  await readyTakes(page);
  await page.clock.runFor(1500);
  expect(await names(page)).toEqual([]);
}
function played(...flags: Flag[]) {
  const s = initial();
  for (const flag of flags) {
    expect(start(s, flag, () => 0.73)).toBe(true);
    for (const reel of s.spin!.nav ?? [0, 1, 2])
      expect(stop(s, reel)).toBe(true);
  }
  return s;
}

test("スタンプは途中ならリプレイの音、12個目は専用音だけ", async ({ page }) => {
  await open(page, { since: 60, games: 60, stamps: 10 });
  await lever(page, "replay");
  await press(page, "12");
  expect(await names(page)).toEqual([]);
  await press(page, "3");
  // The replay chime is synthesized, so no packed sample answers it.
  expect(await names(page)).toEqual([]);
  await lever(page, "replay");
  await press(page, "123");
  // The full card also invites them to practice, after the stamp has landed.
  const landed = ["stampCard", "invitation"];
  expect(await names(page)).toEqual(landed);
  await restored(page);
});

test("練習の開始は効果音を鳴らさず、BGMだけで入る", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await open(page, { since: 9, games: 9 });
  // The settled game still shows the old place. The title comes on the lever.
  await lever(page, "practice16");
  await press(page, "123");
  const waiting = await names(page);
  await lever(page, "miss");
  await press(page, "123");
  expect(await names(page)).toEqual(waiting);
  await restored(page);
});

test("BONUS STARTの看板に専用音を合わせ、押し順ベルと区別する", async ({
  page,
}) => {
  await open(page, played("at", "common"));
  await lever(page, "bell");
  await expect(page.locator("#bonusStart")).toBeVisible();
  const hits = await heard(page);
  expect(hits.map(({ key }) => key)).toEqual(["bonusStart"]);
  await followOrder(page);
  expect(await names(page)).toEqual(["bonusStart", "orderBell"]);
  await restored(page);
});

test("押し順ミスは文字を出さず、第3停止で失敗音を1回だけ鳴らす", async ({
  page,
}) => {
  await open(page, played("at", "common"));
  await lever(page, "bell");
  // The first bell of this bonus is navigated from the right reel.
  await press(page, "12");
  expect(await names(page)).toEqual(["bonusStart"]);
  await press(page, "3");
  expect(await names(page)).toEqual(["bonusStart", "navMiss"]);
  await expect(page.locator("#event")).toHaveText("");
  await restored(page);
  await expect(page.locator("#event")).toHaveText("");
});

test("セッションの停止音は3段階。突破は次のレバーで1回だけ鳴らす", async ({
  page,
}) => {
  await open(page, { mode: "cz", left: 8 });
  await lever(page, "chance");
  await press(page, "31");
  expect(await names(page)).toEqual(["czStop1", "czStop2"]);
  await page.reload();
  await readyTakes(page);
  await press(page, "2");
  expect(await names(page)).toEqual(["czStop3"]);
  await lever(page, "miss");
  expect(await names(page)).toEqual(["czStop3", "partClear"]);
  await press(page, "1");
  expect(await names(page)).toEqual(["czStop3", "partClear", "czStop1"]);
  await restored(page);
});

for (const [mode, sound] of [
  ["normal", "middleCherry"],
  ["rush", "gaugeMax"],
] as const) {
  test("中段チェリーの音は場面で変わる " + mode, async ({ page }) => {
    await open(page, {
      mode,
      ...(mode === "rush" ? { phase: "main", left: 20 } : {}),
    });
    await lever(page, "middleCherry");
    // Only a cherry on the middle row pays, so aim the left reel.
    await aimReel(page, 0);
    await press(page, "2");
    // In the ST a cherry on the left reel already promises the win.
    const left = mode === "rush" ? ["victory"] : [];
    expect(await names(page)).toEqual(left);
    await press(page, "3");
    expect(await names(page)).toEqual([...left, sound]);
    await restored(page);
  });
}

test("夜の公園は場面が変わるレバーで1回だけ鳴らす", async ({ page }) => {
  await open(page, { since: 99, games: 899, liveEnded: true });
  await lever(page, "miss");
  await press(page, "123");
  expect(await names(page)).toEqual([]);
  await lever(page, "miss");
  await expect.poll(() => names(page)).toEqual(["nightPark"]);
  await press(page, "123");
  expect(await names(page)).toEqual(["nightPark"]);
  await restored(page);
});

test("スタンプカードの音は、カードが着地する瞬間に合わせる", async ({
  page,
}) => {
  await open(page, {
    since: 60,
    games: 60,
    cue: { left: 1, track: "drum", prize: "", card: true },
  });
  for (let game = 0; game < 2; game++) {
    await lever(page, "miss");
    await press(page, "123");
  }
  expect(await names(page)).not.toContain("stampCard");
  await lever(page, "miss");
  // The page turns once the picture of the next place is there.
  await expect(page.locator(".scene-cut:not([data-waiting])")).toHaveCount(1);
  await page.clock.runFor(380);
  await expect(page.locator(".stamp-award")).toHaveCount(1);
  const now = await page.evaluate(() => performance.now());
  const [landing, ...rest] = (await heard(page)).filter(
    ({ key }) => key === "stampCard",
  );
  expect(rest).toEqual([]);
  expect(Math.abs(landing.at - now - 705)).toBeLessThan(5);
});
