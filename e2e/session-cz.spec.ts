import type { Page } from "@playwright/test";
import type { GameState } from "../src/engine/types.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import { enterBonus } from "./bonus-entry.ts";
import { test, expect } from "./fixtures.ts";
import { forceDetails, forceNext } from "./debug.ts";
import { finishReveal } from "./award-controls.ts";

const guide = ".lcd > .light-guide";
function read(page: Page): Promise<GameState> {
  return page.evaluate(() => JSON.parse(localStorage.getItem("melslot.v2")!).s);
}
async function press(page: Page, keys = "123") {
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
  for (const key of keys) await page.keyboard.press(key);
}
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0.99;
  });
  await page.goto("/");
});

test("奏者・ロック段階・色を保持。途中で解けたロックや失敗では導光板を出さない", async ({
  page,
}) => {
  const lock = page.locator("#lock");
  for (const [level, color] of [
    ["1", "white"],
    ["2", "green"],
  ]) {
    await forceDetails(page, "cz", {
      result: "miss",
      game: "5",
      role: "bell",
      lock: level,
      color,
      actor: "N",
    });
    await page.click("#lowerPanel");
    await expect(lock).toHaveAttribute("data-lock-color", color);
    await expect(lock).toContainText("ナギ");
    await expect(lock).toContainText("LOCK 1");
    await expect(lock).not.toContainText(/リプレイ|ベル|スイカ|セッション目/);
    await press(page, "3");
    if (level === "2") {
      await page.reload();
      await expect(lock).toHaveAttribute("data-lock-color", color);
      await expect(lock).toContainText("LOCK 2");
    } else await expect(lock).toBeHidden();
    await press(page, "1");
    await expect(lock).toBeHidden();
    await press(page, "2");
    await expect(page.locator(guide)).toHaveCount(0);
  }
});

for (const [kind, game] of [
  ["cz", "1"],
  ["high", "4"],
  ["cz", "8"],
]) {
  test(
    kind +
      "の" +
      game +
      "Gの第3停止で当落を伏せ、次のレバーでプロローグBONUS。追加のCZ消化なし",
    async ({ page }) => {
      await forceDetails(page, kind, {
        result: "now",
        game,
        lock: "3",
        color: "red",
        actor: "M",
      });
      await page.click("#lowerPanel");
      await expect(page.locator("#lock")).toContainText("めるちゃも");
      await press(page, "21");
      await expect(page.locator("#lock")).toContainText("FREEZE");
      await expect(page.locator(guide)).toHaveCount(0);
      expect(await read(page)).toMatchObject({
        mode: "cz",
        games: 0,
        at: 0,
        left: 9 - Number(game),
        spin: { stopped: [1, 0] },
      });
      await page.reload();
      await press(page, "3");
      const question = page.locator("#suspense");
      await expect(question).toHaveText("音は重なるか…!?");
      await expect(page.locator(guide)).toHaveCount(0);
      await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
      await expect(page.locator(".lcd > video")).toBeHidden();
      await expect(page.locator("#at")).toHaveText("0");
      await expect(page.locator("#signalLamp")).toBeHidden();
      await expect(page.locator("#phrase")).toHaveCount(0);
      const prior = await read(page);
      expect(prior).toMatchObject({
        mode: "bonus",
        bonusType: "opening",
        left: 100,
        games: 1,
        at: 1,
        lastClip: "live",
        verdict: { won: true, kind: "opening", clip: "live" },
        spin: null,
        totalIn: 3,
      });
      const now = Date.now();
      await page.clock.install({ time: now });
      await page.clock.pauseAt(now + 60000);
      await page.reload();
      await expect(page.locator(guide)).toHaveCount(0);
      await expect(question).toBeVisible();
      await expect(page.locator("#stage")).toHaveText(
        kind === "high" ? "超セッション" : "セッション",
      );
      await forceNext(page, "common");
      await page.click("#lowerPanel");
      await expect(page.locator("#reels")).toHaveAttribute("aria-busy", "true");
      await expect(question).toBeHidden();
      await expect(page.locator("#lock")).toBeHidden();
      await expect(page.locator(guide)).toHaveCount(1);
      await expect(page.locator("#awardArt")).toBeHidden();
      await finishReveal(page, "paused");
      await expect(question).toBeHidden();
      await expect(page.locator("#awardArt")).toHaveText(/プロローグBONUS/);
      await expect(page.locator("#stage")).toHaveText("プロローグBONUS");
      await expect(page.locator("#count")).toContainText("100 枚");
      await expect(page.locator("#at")).toHaveText("1");
      await press(page);
      await expect(page.locator(guide)).toHaveCount(0);
      expect(await read(page)).toMatchObject({
        mode: "bonus",
        bonusType: "opening",
        at: 1,
        games: 2,
        totalIn: 6,
        left: 85,
        spin: null,
        verdict: null,
      });
    },
  );
}

test("上位CZの和楽器合奏。途中当選も最終G復活も、次のレバーで上位ATへ直行", async ({
  page,
}) => {
  const movie = page.locator(".lcd > video");
  const question = page.locator("#suspense");
  const award = page.locator('#awardArt[data-kind="upper"]');
  for (const result of ["now", "revive"]) {
    await forceDetails(
      page,
      "extra",
      result === "now"
        ? { result, game: "4", role: "replay", lock: "3", actor: "M" }
        : { result },
    );
    await page.click("#lowerPanel");
    const lock = page.locator("#lock");
    await expect(lock).toContainText(result === "now" ? "和太鼓" : "三味線");
    await press(page, "31");
    await expect(lock).toContainText(result === "now" ? "FREEZE" : "ENCORE");
    const prior = await read(page);
    expect(prior.mode).toBe("extra");
    expect(prior.left).toBe(result === "now" ? 7 : 1);
    await press(page, "2");
    await expect(question).toHaveText("響き合うか…!?");
    await expect(page.locator(guide)).toHaveCount(0);
    await expect(movie).toBeHidden();
    await expect(award).toBeHidden();
    expect(await read(page)).toMatchObject({
      games: prior.games + 1,
      mode: "rush",
      phase: "main",
      upper: true,
      left: 50,
      lastClip: "live",
      verdict: { won: true, kind: "upper", clip: "live" },
    });
    await page.reload();
    await expect(question).toBeVisible();
    await forceNext(page, "miss");
    await page.click("#lowerPanel");
    await expect(award.locator("b")).toHaveText("ライブRUSH");
    await expect(question).toBeHidden();
    await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
    await expect(movie).toBeHidden();
    await expect(page.locator(guide)).toHaveCount(0);
    await press(page);
    await expect(award).toBeVisible();
    expect(await read(page)).toMatchObject({
      resultNotice: { won: true, kind: "upper", clip: "live" },
      games: prior.games + 2,
      upper: true,
      left: 49,
      verdict: null,
    });
  }
});

test("BONUSの期待演出からレバーでセッション柄を揃える。演出オフ・視差効果の抑制時はすぐに成功画面", async ({
  page,
}) => {
  await forceNext(page, "judge");
  await page.click("#lowerPanel");
  await press(page);
  await expect(page.locator("#suspense")).toHaveText("つながるか…!?");
  await expect(page.locator(guide)).toHaveCount(0);
  await page.click("#lowerPanel");
  await expect(page.locator(guide + " .guide-burst")).toHaveCount(1);
  await expect(page.locator(guide)).toHaveCount(0);
  await expect(page.locator("#awardArt")).toContainText("ボーナス確定");
  await press(page);
  // Continue from a paying red single, after LIVE JUDGE has decided it.
  const bonus = enterBonus(initial(), "bonus");
  expect(start(bonus, "common", () => 0.99)).toBe(true);
  for (const i of [0, 1, 2]) expect(stop(bonus, i)).toBe(true);
  await page.evaluate((state) => {
    const saved = JSON.parse(localStorage.getItem("melslot.v2") ?? "{}");
    localStorage.setItem(
      "melslot.v2",
      JSON.stringify({ levels: {}, sound: false, ...saved, s: state }),
    );
  }, bonus);
  await page.reload();

  for (const reduced of [false, true]) {
    if (reduced) await page.emulateMedia({ reducedMotion: "reduce" });
    await page.click("#menu");
    await page.selectOption("#moviesMode", reduced ? "all" : "off");
    await page.click("#ok");
    await forceDetails(page, "cz", { result: "now", game: "2", lock: "3" });
    await page.click("#lowerPanel");
    await press(page);
    // Forcing a new contest interrupts the current bonus. Only its
    // result and the teaser may appear before the next accepted lever.
    const result = page.locator("#bonusResult");
    await expect(result).toBeVisible();
    await expect(result).toHaveAttribute(
      "data-kind",
      reduced ? "opening" : "bonus",
    );
    await expect(result).toContainText("まだ続く…!?");
    await expect(page.locator("#suspense")).toBeHidden();
    await expect(page.locator("#awardArt")).toBeHidden();
    await page.click("#lowerPanel");
    await expect(result).toBeHidden();
    await expect(page.locator("#awardArt")).toContainText("プロローグBONUS");
    await expect(page.locator(guide)).toHaveCount(0);
    await expect(page.locator(".spinning")).toHaveCount(3);
    await press(page);
  }
});

test("軽量設定でもセッション柄揃いで導光板の白芯と虹を残し、連打しても1Gのまま", async ({
  page,
}) => {
  await page.click("#menu");
  await page.selectOption("#moviesMode", "major");
  await page.click("#ok");
  await forceDetails(page, "cz", { result: "now", game: "2", lock: "3" });
  await page.click("#lowerPanel");
  await press(page);
  await page.click("#lowerPanel");
  const plate = page.locator(guide);
  await expect(plate.locator(".guide-core, .guide-prism")).toHaveCount(2);
  await expect(plate.locator(".guide-burst, i")).toHaveCount(0);
  await page.keyboard.press("Space");
  await expect(plate).toHaveCount(1);
  await expect(plate).toHaveCount(0);
  await expect(page.locator("#stage")).toHaveText("プロローグBONUS");
  await expect(page.locator("#games")).toHaveText("1");
  await expect(page.locator(".spinning")).toHaveCount(3);
});
