import type { Page } from "@playwright/test";
import type { GameState } from "../src/engine/types.ts";
import { test, expect } from "./fixtures.ts";
import { forceDetails, forceNext } from "./debug.ts";

const guide = ".lcd > .light-guide";
function read(page: Page): Promise<GameState> {
  return page.evaluate(() => JSON.parse(localStorage.getItem("melslot.v1")!).s);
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
      "G当選時は第3停止で100枚のプロローグ。追加のCZ消化なし",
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
      await expect(page.locator(guide)).toHaveCount(1);
      await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
      await expect(page.locator(".lcd > video")).toBeVisible();
      await expect(page.locator("#phrase")).toBeHidden();
      const prior = await read(page);
      expect(prior).toMatchObject({
        mode: "bonus",
        bonusType: "opening",
        left: 100,
        games: 1,
        at: 1,
        lastClip: "live",
        pendingReveal: "session",
        spin: null,
        totalIn: 3,
      });
      await page.reload();
      await expect(page.locator(guide)).toHaveCount(0);
      await expect(page.locator("#stage")).toContainText("オープニング");
      await expect(page.locator("#count")).toContainText("100 枚");
      await forceNext(page, "common");
      await page.click("#lowerPanel");
      await expect(page.locator("#reels")).toHaveAttribute("aria-busy", "true");
      await expect(page.locator("#lock")).toBeHidden();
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
        pendingReveal: null,
      });
    },
  );
}

test("上位CZは途中当選も最終G復活も第3停止で上位AT。導光板の上から映像を閉じられる", async ({
  page,
}) => {
  const movie = page.locator(".lcd > video");
  for (const result of ["now", "revive"]) {
    await forceDetails(
      page,
      "extra",
      result === "now"
        ? { result, game: "4", role: "replay", lock: "3" }
        : { result },
    );
    await page.click("#lowerPanel");
    await press(page, "31");
    await expect(page.locator("#lock")).toContainText(
      result === "now" ? "FREEZE" : "ENCORE",
    );
    const prior = await read(page);
    expect(prior.mode).toBe("extra");
    expect(prior.left).toBe(result === "now" ? 7 : 1);
    await press(page, "2");
    await expect(page.locator(guide)).toHaveCSS("pointer-events", "none");
    await expect(movie).toBeVisible();
    expect(await read(page)).toMatchObject({
      games: prior.games + 1,
      mode: "rush",
      phase: "main",
      upper: true,
      left: 50,
      lastClip: "live",
      pendingReveal: "session",
    });
    await movie.click();
    await expect(movie).toBeHidden();
    await expect(page.locator(guide)).toHaveCount(0);
  }
});

test("ATのボーナス確定時に点灯し、演出オフと視差効果の抑制時は出さない", async ({
  page,
}) => {
  await forceNext(page, "at");
  await page.click("#lowerPanel");
  await press(page);
  await expect(page.locator(guide)).toHaveCount(0);
  await page.locator(".lcd > video").click();
  await forceNext(page, "bonus");
  await page.click("#lowerPanel");
  await press(page);
  const plate = page.locator(guide);
  await expect(plate.locator(".guide-burst")).toHaveCount(1);
  const title = page.locator('.lcd > .filmTitle[data-film="bonus"]');
  await expect(title).toBeVisible();
  const z = (el: Element) => Number(getComputedStyle(el).zIndex);
  expect(await title.evaluate(z)).toBeGreaterThan(await plate.evaluate(z));
  await page.click("#lowerPanel");
  await expect(plate).toHaveCount(0);
  await expect(title).toHaveCount(0);
  await page.click("#menu");
  await page.selectOption("#moviesMode", "off");
  await page.click("#ok");
  for (const reduced of [false, true]) {
    if (reduced) {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.click("#menu");
      await page.selectOption("#moviesMode", "all");
      await page.click("#ok");
    }
    await forceDetails(page, "cz", { result: "now", game: "2", lock: "3" });
    await page.click("#lowerPanel");
    await press(page);
    await expect(page.locator(guide)).toHaveCount(0);
    await expect(page.locator("#phrase")).toBeHidden();
    expect(await read(page)).toMatchObject({
      mode: "bonus",
      bonusType: "opening",
      left: 100,
      spin: null,
    });
  }
});

test("軽量設定でも当選の白芯と虹を残し、次のレバーで点灯を終了する", async ({
  page,
}) => {
  await page.click("#menu");
  await page.selectOption("#moviesMode", "major");
  await page.click("#ok");
  await forceDetails(page, "cz", { result: "now", game: "2", lock: "3" });
  await page.click("#lowerPanel");
  await press(page);
  const plate = page.locator(guide);
  await expect(plate.locator(".guide-core, .guide-prism")).toHaveCount(2);
  await expect(plate.locator(".guide-burst, i")).toHaveCount(0);
  await page.click("#lowerPanel");
  await expect(plate).toHaveCount(0);
  await expect(page.locator("#stage")).toContainText("オープニング");
  await page.click("#lowerPanel");
  await expect(page.locator(".frame")).toHaveAttribute(
    "data-reveal",
    "session",
  );
  await expect(page.locator(".spinning")).toHaveCount(3);
});

test("旧版でV獲得後のCZを復元すると残りGを消化せず、AT回数と投入を重複させない", async ({
  page,
}) => {
  // Record an actual entry, then model the three no-pay spins in the old
  // format where V could be earned while five games still remained.
  await forceNext(page, "cz");
  await page.click("#lowerPanel");
  await press(page);
  await page.click(".lcd > video");
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem("melslot.v1")!);
    Object.assign(data.s, {
      passed: true,
      czAnnounced: true,
      left: 5,
      games: 4,
      totalIn: 12,
      coins: 488,
      lastClip: "",
      message: "",
      pay: 0,
      lastRole: "miss",
    });
    delete data.s.pendingReveal;
    localStorage.setItem("melslot.v1", JSON.stringify(data));
  });
  await page.reload();
  await expect(page.locator("#phrase")).toBeHidden();
  await expect(page.locator("#count")).toHaveText("残り 100 枚");
  await expect(page.locator("#at")).toHaveText("1");
  await expect(page.locator("#coins")).toHaveText("488");
  await forceNext(page, "miss");
  await page.reload();
  expect(await read(page)).toMatchObject({
    mode: "bonus",
    bonusType: "opening",
    left: 100,
    at: 1,
    games: 4,
    totalIn: 12,
    pendingReveal: "session",
    spin: null,
  });
  await page.click("#lowerPanel");
  await expect(page.locator("#reels")).toHaveAttribute("aria-busy", "true");
  expect(await read(page)).toMatchObject({
    at: 1,
    games: 4,
    totalIn: 15,
    coins: 485,
    pendingReveal: null,
    spin: { stopped: [] },
  });
});
