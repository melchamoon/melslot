import { finishReveal } from "./award-controls.ts";
import { sevenLanding, sevenHold } from "../src/reveal-timing.ts";
import type { Page } from "@playwright/test";
import { skyIntroMs } from "../src/blue-collect.ts";
import { initial } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import { forceDetails, forceNext } from "./debug.ts";
import { expect, test } from "./fixtures.ts";

function read(page: Page): Promise<GameState> {
  return page.evaluate(
    () => JSON.parse(window.testSave.getItem("melslot.v3")!).s,
  );
}
const pull = (page: Page) => page.click("#lowerPanel");
async function stop(page: Page, keys = "213") {
  for (const key of keys) await page.keyboard.press(key);
}
const panel = "#judgeView";
const step = (page: Page, name: string) =>
  expect(page.locator(panel)).toHaveAttribute("data-step", name);
const amount = (page: Page, n: number) =>
  expect(page.locator(".judge-value")).toHaveText(String(n));
const budget = (s: GameState) => [
  s.games,
  s.totalIn,
  s.totalOut,
  s.coins,
  s.replay,
  s.bet,
];

test.beforeEach(async ({ page }) => {
  const now = Date.UTC(2026, 1, 1);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.goto("/");
});
async function live(page: Page, settings: Record<string, string>) {
  await forceDetails(page, "judge", settings);
  await pull(page);
  await stop(page);
  await pull(page);
  await finishReveal(page, "paused");
  const art = page.locator("#awardArt[data-confirmed][data-kind=judge]");
  await expect(art).toContainText("ボーナス確定");
  await expect(art.locator(":scope > div")).toHaveText("ボーナス確定");
  await expect(art.locator(":scope > img")).toHaveAttribute(
    "src",
    /bonus-celebrate[.]jpg$/,
  );
  await expect(art).toHaveAttribute("data-tone", "gold");
  await expect(art.locator(":scope > div > b")).toBeHidden();
  await expect(page.locator("#stage")).toHaveText("ボーナス");
  await expect(page.locator("#count")).toBeEmpty();
  await expect(art.locator('img[src*="7-"]')).toHaveCount(0);
  await expect(page.locator("#skills")).toBeHidden();
  await expect(page.locator("#bonusOrder")).toBeHidden();
  expect((await read(page)).judge?.kind).toBeUndefined();
  await stop(page);
  await pull(page);
  await step(page, "live");
  await expect(page.locator(panel)).toHaveAttribute("data-stops", "0");
}
async function finishSeven(page: Page) {
  if (!(await page.locator(".frame[data-reveal]").count())) return;
  const kind = (await read(page)).judge?.kind;
  if (!kind) throw new Error("7揃いの種類が未決定");
  await page.clock.runFor(sevenLanding[kind] + sevenHold);
}
async function seven(page: Page, settings: Record<string, string>) {
  await live(page, settings);
  await stop(page);
  await step(page, "ready");
  const before = await read(page);
  expect(before.judge?.kind).toBeUndefined();
  await pull(page);
  await step(page, "align");
  await finishSeven(page);
  await step(page, "seven");
  const type = page.locator(panel);
  await expect(type).toHaveAttribute("data-kind", settings.kind);
  await expect(type.locator(".judge-sevens img")).toHaveCount(
    settings.kind === "double" ? 2 : 1,
  );
  expect(budget(await read(page))).toEqual(budget(before));
}
test("途中復帰・二重押し・別タブでも決定レバーまで種類を出さず、BETを増やさない", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await live(page, { kind: "bonus" });
  await stop(page, "33");
  const first = await read(page);
  await page.reload();
  await step(page, "live");
  await expect(page.locator(panel)).toHaveAttribute("data-stops", "1");
  await expect(page.locator(".spinning")).toHaveCount(2);
  expect((await read(page)).spin).toEqual(first.spin);
  await stop(page, "12");
  await step(page, "ready");
  await expect(
    page.locator("#judgeView[data-kind],.judge-sevens img"),
  ).toHaveCount(0);
  await expect(page.locator(".judge-title")).toHaveText("LIVE JUDGE");
  await page.click("#menu");
  await page.click("#ok");
  const before = await read(page);
  expect(before.judge?.kind).toBeUndefined();
  const other = await context.newPage();
  await other.goto("/");
  await step(other, "ready");
  await page.bringToFront();
  await pull(page);
  await finishSeven(page);
  await step(page, "seven");
  await step(other, "seven");
  await expect(other.locator(".judge-title")).toHaveText("BIG BONUS");
  await expect(other.locator(".judge-sevens img[alt=赤7]")).toHaveCount(1);
  await expect(other.locator(".judge-title")).toBeInViewport({ ratio: 1 });
  expect(budget(await read(other))).toEqual(budget(before));
  await other.bringToFront();
  await other.keyboard.press("b");
  await expect(other.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "start",
  );
  await finishSeven(page);
  await step(page, "seven");
  expect((await read(page)).coins).toBe(before.coins - 3);
  await other.close();
  await page.bringToFront();
  await pull(page);
  await expect(page.locator(".spinning")).toHaveCount(3);
  expect((await read(page)).coins).toBe(before.coins - 3);
});

test("赤7ダブルは200枚確定。復帰後の次レバーから3リールで払い出す", async ({
  page,
}) => {
  await seven(page, { kind: "double" });
  await expect(page.locator(".judge-title")).toHaveText("W BONUS");
  const won = await read(page);
  expect(won).toMatchObject({
    left: 200,
    bonusType: "double",
    amount: null,
    amountResult: null,
  });
  await page.reload();
  await finishSeven(page);
  await step(page, "seven");
  await forceNext(page, "bell");
  await pull(page);
  await expect(page.locator(panel)).toBeHidden();
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator("#bonusOrder")).toBeVisible();
  await expect(page.getByLabel("中リール停止")).toBeEnabled();
  const started = await read(page);
  expect(started.games).toBe(won.games);
  expect(started.totalIn - won.totalIn).toBe(won.replay ? 0 : 3);
  expect(started.spin?.nav).toHaveLength(3);
  for (const i of started.spin!.nav!) await page.keyboard.press(String(i + 1));
  expect(await read(page)).toMatchObject({
    left: 185,
    games: won.games + 1,
    amount: null,
    amountResult: null,
    bonusProgress: { kind: "double", games: 1, paid: 15 },
  });
});

for (const outcome of ["bell", "cross", "common", "replay"]) {
  test("青7の6G保証と第3停止の上乗せ・終了 " + outcome, async ({ page }) => {
    await seven(page, { kind: "blue", outcome });
    await expect(page.locator(".judge-title")).toHaveText("SKY BONUS");
    const gain = page.locator(".judge-add");
    const base = outcome === "cross" ? 250 : 300;
    await pull(page);
    await step(page, "amount");
    await amount(page, base);
    await expect(gain).toBeHidden();
    const remaining = page.locator("#judgeView .award-games");
    await expect(remaining).toBeVisible();
    await expect(remaining.locator("b")).toHaveCSS(
      "color",
      "rgb(255, 244, 173)",
    );
    await expect(remaining.locator("b")).toHaveCSS(
      "font-size",
      await remaining.evaluate((el) => getComputedStyle(el).fontSize),
    );
    const title = (await page.locator(".judge-title").boundingBox())!;
    const box = (await remaining.boundingBox())!;
    expect(box.x).toBeCloseTo(title.x, 0);
    expect(box.y).toBeGreaterThan(title.y);
    const label = outcome === "cross" ? "LAST 0G" : "EXTRA";
    await expect(remaining).toHaveText(label);
    await expect(page.locator("#bonusOrder")).toBeHidden();
    await expect(page.locator(".stops button[data-nav]")).toHaveCount(0);
    await stop(page, "33");
    await amount(page, base);
    await page.reload();
    await expect(remaining).toHaveText(label);
    await expect(page.locator("#bonusOrder")).toBeHidden();
    await stop(page, "1");
    await amount(page, base);
    await expect(gain).toBeHidden();
    await stop(page, "2");
    if (outcome === "bell" || outcome === "common") {
      await step(page, "result");
      await expect(remaining).toBeHidden();
      await expect(gain).toBeHidden();
      expect((await read(page)).amountResult).toEqual({
        kind: "blue",
        value: base,
        last: 0,
      });
      return;
    }
    await step(page, "amount");
    await expect(remaining).toHaveText(label);
    const saved = await read(page);
    const value = saved.amount!.value;
    expect(outcome === "cross" ? [300] : [350, 400]).toContain(value);
    await page.clock.runFor(skyIntroMs);
    await amount(page, base);
    await expect(gain).toHaveText("＋" + (value - base));
    if (outcome === "cross") {
      await page.reload();
      await expect(remaining).toHaveText("LAST 0G");
    }
    await forceNext(page, "miss");
    await pull(page);
    await expect(remaining).toHaveText("EXTRA");
    expect((await read(page)).totalIn).toBe(
      saved.totalIn + (outcome === "replay" ? 0 : 3),
    );
    await stop(page);
    await step(page, "result");
    await amount(page, value);
  });
}
test("残高0でも種類判定を完了し、次のW消化ゲームから500枚を借りて1回だけ賭ける", async ({
  page,
}) => {
  await page.evaluate(
    (s) =>
      window.testSave.setItem(
        "melslot.v3",
        JSON.stringify({ s, sound: false }),
      ),
    { ...initial(), coins: 9 },
  );
  await page.reload();
  await seven(page, { kind: "double" });
  expect(await read(page)).toMatchObject({ coins: 0, games: 3, loan: 0 });
  await pull(page);
  await expect(page.locator("#borrow")).toBeVisible();
  await page.click("#borrow");
  await finishSeven(page);
  await step(page, "seven");
  await pull(page);
  await expect(page.locator(".spinning")).toHaveCount(3);
  expect(await read(page)).toMatchObject({
    coins: 497,
    loan: 500,
    totalIn: 12,
    left: 200,
    amount: null,
    games: 3,
  });
});

test("同じベルでも汎用の確定札とLIVE JUDGEはナビなし。赤7の消化開始から初めて3つのナビが出る", async ({
  page,
}) => {
  await forceDetails(page, "judge", { kind: "bonus" });
  await pull(page);
  await stop(page);
  for (const confirmed of [true, false]) {
    await forceNext(page, "bell");
    await pull(page);
    if (confirmed) await finishReveal(page, "paused");
    if (confirmed)
      await expect(
        page.locator("#awardArt[data-confirmed][data-kind=judge]"),
      ).toBeVisible();
    else await step(page, "live");
    expect((await read(page)).spin).toMatchObject({ role: "bell", nav: null });
    await expect(
      page.locator(
        "#bonusOrder:visible,.stops [data-nav],#bonusStart,#encoreStart",
      ),
    ).toHaveCount(0);
    await stop(page);
  }
  await pull(page);
  await finishSeven(page);
  await step(page, "seven");
  await forceNext(page, "bell");
  await pull(page);
  await expect(page.locator("#judgeView")).toBeHidden();
  await expect(page.locator("#bonusOrder > span:visible")).toHaveCount(3);
  await expect(page.locator(".stops button[data-nav]")).toHaveCount(3);
  await stop(page, "321");
  expect((await read(page)).pay).toBe(15);
});
