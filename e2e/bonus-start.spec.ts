import { addSaveInitScript } from "./save-script.ts";
import type { Page } from "@playwright/test";
import { initial, start, stop } from "../src/engine/game.ts";
import type { Flag, GameState, JudgeKind } from "../src/engine/types.ts";
import { payingBonus } from "./bonus-entry.ts";
import { choose, forceNext, openDebug } from "./debug.ts";
import { expect, test } from "./fixtures.ts";

function game(s: GameState, flag: Flag) {
  expect(start(s, flag, () => 0.73)).toBe(true);
  for (const reel of s.spin!.nav ?? [0, 1, 2]) expect(stop(s, reel)).toBe(true);
}

type Entry = "at" | "legend" | JudgeKind;
const judged = (flag: Entry): flag is JudgeKind =>
  flag !== "at" && flag !== "legend";

// Direct entries pay one game under their notice. A seven enters through
// LIVE JUDGE and waits on its decided kind (blue on the TOTAL of its stage).
function announced(flag: Entry, end = false) {
  const s = initial();
  if (judged(flag)) payingBonus(s, flag);
  else game(s, flag);
  if (end) s.left = 1;
  if (end || !judged(flag)) game(s, end ? "bell" : "common");
  if (end) expect(s.bonusResult).toBeTruthy();
  else if (!judged(flag)) expect(s.bonusNotice).toBeTruthy();
  return s;
}

async function resume(page: Page, state: GameState) {
  await addSaveInitScript(
    page,
    (s) => {
      if (!localStorage.getItem("melslot.v3"))
        window.testSave.setItem(
          "melslot.v3",
          JSON.stringify({ s, levels: {}, sound: false }),
        );
    },
    state,
  );
  const date = Date.UTC(2026, 3, 24);
  await page.clock.install({ time: date });
  await page.clock.pauseAt(date + 30000);
  await page.goto("/");
}

const press = (page: Page) => page.keyboard.press("Space");
const startCard = "#bonusStart";
const variants = [
  ["at", "プロローグBONUS", 0],
  ["blue", "SKY BONUS", 1],
  ["double", "W BONUS", 2],
] as const;

for (const [flag, title, sevens] of variants) {
  test(`確定画から${title}の開始を一度だけ表示する`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    const s = announced(flag);
    await resume(page, s);
    const intro = page.locator(startCard);
    const notice = page.locator(
      flag === "blue"
        ? "#skyView"
        : judged(flag)
          ? "#judgeView"
          : "#awardArt[data-confirmed]",
    );
    await expect(notice).toBeVisible();
    await expect(intro).toHaveCount(0);
    await forceNext(page, "bell");
    await page.keyboard.press("b");
    await expect(notice).toBeVisible();
    await expect(page.locator("#lowerPanel")).toHaveAttribute(
      "data-action",
      "start",
    );
    await expect(intro).toHaveCount(0);
    await press(page);
    // The TOTAL fades out above the first moments of the payout.
    if (flag === "blue") await page.clock.runFor(400);
    await expect(notice).toBeHidden();
    await expect(intro.locator("strong")).toHaveText("BONUS START");
    await expect(intro).toHaveCSS("animation-duration", "1.8s");
    await expect(intro.locator("b")).toHaveText(title);
    await expect(intro.locator("img")).toHaveCount(sevens);
    // Only the prologue strikes in the extruded gold of the live opening.
    const gold = intro.locator("strong .gold-letters");
    if (flag === "at") {
      await expect(gold).toHaveText(["BONUS", "START"]);
      await expect(gold.last()).toHaveCSS("animation-name", "pro-slam");
      await expect(intro.locator(".pro-halo")).toHaveAttribute(
        "aria-hidden",
        "true",
      );
    } else await expect(gold).toHaveCount(0);
    await expect(page.locator(".stops button:enabled")).toHaveCount(3);
    await expect(page.locator("#bonusOrder [data-nav]")).toHaveCount(3);
    await expect(page.locator(".scene-cut")).toHaveCount(0);
    await page.evaluate(() => document.fonts.ready);
    const places = await intro.evaluate((card) => {
      const get = (selector: string) =>
        document.querySelector(selector)!.getBoundingClientRect();
      const box = card.getBoundingClientRect();
      const word = get("#bonusStart strong");
      const order =
        card.parentElement!.querySelector<HTMLElement>("#bonusOrder")!;
      return [
        box.top - get("#stage").bottom,
        (order.hidden
          ? get(".lcd").bottom
          : order.getBoundingClientRect().top) - box.bottom,
        word.left - box.left,
        box.right - word.right,
      ];
    });
    expect(Math.min(...places)).toBeGreaterThanOrEqual(0);
    await press(page);
    await expect(page.locator(".reel.spinning")).toHaveCount(2);
    await expect(intro).toBeVisible();
    await press(page);
    await expect(intro).toBeVisible();
    await press(page);
    await expect(intro).toHaveCount(0);
    await page.clock.fastForward(500);
    await expect(page.locator("#pay")).toHaveText("15");
    await page.keyboard.press("b");
    await press(page);
    await expect(intro).toHaveCount(0);
  });
}

test("時間満了や回転中の再読込で再演しない", async ({ page }) => {
  const s = announced("bonus");
  await resume(page, s);
  await page.keyboard.press("b");
  await press(page);
  const intro = page.locator(startCard);
  await page.clock.fastForward(1799);
  await expect(intro).toBeVisible();
  await page.clock.fastForward(1);
  await expect(intro).toHaveCount(0);
  await expect(page.locator(".reel.spinning")).toHaveCount(3);
  await page.evaluate(
    (saved) => {
      window.testSave.setItem(
        "melslot.v3",
        JSON.stringify({ s: saved, levels: {}, sound: false }),
      );
    },
    { ...s },
  );
  await page.reload();
  await page.keyboard.press("b");
  await press(page);
  await expect(intro).toBeVisible();
  await page.reload();
  await expect(intro).toHaveCount(0);
  await expect(page.locator(".reel.spinning")).toHaveCount(3);
});

test("確定中に1Gで終了した場合はリザルト後に開始表示を出さない", async ({
  page,
}) => {
  await resume(page, announced("bonus", true));
  await expect(page.locator("#bonusResult")).toBeHidden();
  await page.keyboard.press("b");
  await expect(page.locator("#bonusResult")).toBeVisible();
  await press(page);
  await expect(page.locator("#bonusResult")).toBeHidden();
  await expect(page.locator(startCard)).toHaveCount(0);
});

test("高速オートでは開始を待たせない", async ({ page }) => {
  const state = announced("bonus");
  await resume(page, state);
  await page.evaluate(
    (saved) => {
      window.testSave.setItem(
        "melslot.v3",
        JSON.stringify({ s: saved, levels: {}, sound: false }),
      );
    },
    { ...state },
  );
  await page.reload();
  await openDebug(page, "run");
  await choose(page, "autoSpeed", 2);
  await page.click("#auto");
  await page.clock.fastForward(170);
  await expect(page.locator(".stops button:enabled")).toHaveCount(3);
  await expect(page.locator(startCard)).toHaveCount(0);
});
