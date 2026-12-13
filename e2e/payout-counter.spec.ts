import type { Page } from "@playwright/test";
import { initial, start, stop } from "../src/engine/game.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import { toggleAuto } from "./debug.ts";
import { expect, test } from "./fixtures.ts";

test.beforeEach(async ({ page }) => {
  const now = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.goto("/");
});

async function ready(
  page: Page,
  role: Flag = "common",
  state: Partial<GameState> = {},
) {
  const s: GameState = { ...initial(), games: 80, moviesMode: "off", ...state };
  expect(start(s, role, () => 0.98)).toBe(true);
  for (const reel of [0, 1]) expect(stop(s, reel)).toBe(true);
  await page.evaluate(
    (snapshot) =>
      localStorage.setItem(
        "melslot.v1",
        JSON.stringify({ s: snapshot, sound: false, levels: {} }),
      ),
    s,
  );
  await page.reload();
  await expect(page.locator(".spinning")).toHaveCount(1);
}
const finish = (page: Page) => page.keyboard.press("3");
const lever = (page: Page) => page.keyboard.press("Space");
const saved = (page: Page): Promise<GameState> =>
  page.evaluate(() => JSON.parse(localStorage.getItem("melslot.v1")!).s);
async function amounts(page: Page, coins: number, pay: number) {
  const values = await page.locator("#coins, #pay").allTextContents();
  expect(values).toEqual([coins.toLocaleString("en-US"), String(pay)]);
}

test("第3停止で15枚を即精算し、所持と払出を500msで1枚ずつ表示。メニューでも再開しない", async ({
  page,
}) => {
  await ready(page, "common", { coins: 996 });
  await amounts(page, 993, 0);
  await finish(page);
  const settled = await saved(page);
  expect(settled).toMatchObject({
    coins: 1008,
    pay: 15,
    totalOut: 15,
    spin: null,
    games: 81,
  });
  await amounts(page, 993, 0);
  let elapsed = 0;
  for (let paid = 1; paid <= 15; paid++) {
    const due = Math.ceil((paid * 500) / 15);
    await page.clock.runFor(due - elapsed - 1);
    await amounts(page, 992 + paid, paid - 1);
    await page.clock.runFor(1);
    await amounts(page, 993 + paid, paid);
    elapsed = due;
    if (paid === 4) await page.click("#menu");
    if (paid === 6) await page.click("#ok");
  }
  await page.clock.runFor(700);
  await amounts(page, 1008, 15);
  expect(await saved(page)).toEqual(settled);
});

test("遅れた描画は現在時刻に追いつき、再読み込みは確定額をそのまま復元する", async ({
  page,
}) => {
  await ready(page);
  await finish(page);
  await page.clock.fastForward(490);
  await amounts(page, 511, 14);
  await page.clock.fastForward(10);
  await amounts(page, 512, 15);
  await ready(page, "middleCherry");
  await finish(page);
  await page.clock.runFor(250);
  await amounts(page, 498, 1);
  await page.reload();
  await amounts(page, 499, 2);
  await page.clock.fastForward(900);
  await amounts(page, 499, 2);
  expect(await saved(page)).toMatchObject({ games: 81, totalOut: 2 });
});

test("途中の次レバーと手動BETは待たせず、古いカウントが新しい残高に重ならない", async ({
  page,
}) => {
  for (const manualBet of [true, false]) {
    await ready(page, "common", { manualBet });
    await finish(page);
    await page.clock.runFor(100);
    await amounts(page, 500, 3);
    await lever(page);
    await amounts(page, 509, 0);
    if (manualBet) {
      await expect(page.locator("#lowerPanel")).toHaveAttribute(
        "data-action",
        "lever",
      );
      await lever(page);
    }
    await expect(page.locator(".spinning")).toHaveCount(3);
    await page.clock.runFor(500);
    await amounts(page, 509, 0);
    expect(await saved(page)).toMatchObject({
      totalIn: 6,
      totalOut: 15,
      games: 81,
    });
  }
});

test("0枚・リプレイ・押し順ミスでは増やさず、残り1枚での貸出は500枚を即反映する", async ({
  page,
}) => {
  for (const role of ["miss", "replay", "bell"] as const) {
    const bonus = {
      mode: "bonus",
      bonusType: "bonus",
      left: 100,
      phase: "main",
    } as const;
    await ready(page, role, role === "bell" ? bonus : {});
    if (role === "bell")
      expect((await saved(page)).spin?.nav).not.toEqual([0, 1, 2]);
    await finish(page);
    await amounts(page, 497, 0);
    await page.clock.runFor(500);
    await amounts(page, 497, 0);
    expect(await saved(page)).toMatchObject({
      pay: 0,
      coins: 497,
      totalOut: 0,
      replay: role === "replay",
    });
  }
  await ready(page, "chance", { coins: 3 });
  await finish(page);
  await expect(page.locator("#borrow")).toBeVisible();
  expect(await saved(page)).toMatchObject({ coins: 1, pay: 1 });
  await page.click("#borrow");
  await amounts(page, 501, 1);
  await page.clock.runFor(700);
  await amounts(page, 501, 1);
  expect(await saved(page)).toMatchObject({
    coins: 501,
    pay: 1,
    totalOut: 1,
    loan: 500,
  });
});

test("オートの次ゲームも所持表示の完了を待たず、二重加算しない", async ({
  page,
}) => {
  await ready(page);
  await toggleAuto(page);
  await page.clock.runFor(180);
  expect(await saved(page)).toMatchObject({
    games: 81,
    coins: 512,
    totalOut: 15,
  });
  await page.clock.runFor(200);
  await amounts(page, 503, 6);
  await page.clock.runFor(120);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await toggleAuto(page);
  await page.clock.runFor(700);
  await amounts(page, 509, 0);
  expect(await saved(page)).toMatchObject({
    totalIn: 6,
    totalOut: 15,
    games: 81,
  });
});

test("別タブは確定額を読み、そこでの次レバーは元のタブのカウントも終了する", async ({
  page,
  context,
}) => {
  await ready(page);
  const other = await context.newPage();
  await other.goto("/");
  await finish(page);
  await expect(other.locator("#games")).toHaveText("81");
  await amounts(other, 512, 15);
  await page.clock.runFor(100);
  await lever(other);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await page.clock.runFor(800);
  await amounts(page, 509, 0);
  await amounts(other, 509, 0);
  expect(await saved(page)).toMatchObject({
    games: 81,
    totalIn: 6,
    totalOut: 15,
  });
  await other.close();
});
