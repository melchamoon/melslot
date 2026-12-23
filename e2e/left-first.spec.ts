import type { Page } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import { enterBonus } from "./bonus-entry.ts";
import { forceDetails, forceNext } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { savedGame, seedSave } from "./save.ts";

const notice = (page: Page) => page.locator("#leftFirst");
const lever = (page: Page) => page.click("#lowerPanel");
async function press(page: Page, keys: string) {
  for (const key of keys) await page.keyboard.press(key);
}
async function stops(page: Page, keys: string) {
  await expect(page.locator(".spinning")).toHaveCount(3);
  await press(page, keys);
}
// Misses only. No rare role and no transfer can hide the notice.
async function open(page: Page, s: GameState = initial()) {
  await seedSave(page, { s, sound: false }, 0.98);
  await page.goto("/");
}

test("通常時に中・右から止めると左押しを促し、次の1ゲームだけ抽選と進行を止める", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page);
  await lever(page);
  await stops(page, "1");
  await expect(notice(page)).toBeHidden();
  await press(page, "23");
  await lever(page);
  await stops(page, "3");
  await expect(notice(page)).toHaveText(
    "左リールから止めてくださいこのあと1ゲームは抽選しません",
  );
  const words = await page.locator(".lcd").evaluate((lcd) => {
    const screen = lcd.getBoundingClientRect();
    const box = document.getElementById("leftFirst")!.getBoundingClientRect();
    return (
      box.left >= screen.left &&
      box.right <= screen.right &&
      box.top >=
        document.getElementById("stage")!.getBoundingClientRect().bottom
    );
  });
  expect(words).toBe(true);
  await press(page, "12");
  const wrong = await savedGame(page);
  expect(wrong).toMatchObject({ penalty: 1, games: 2, since: 2 });
  await page.reload();
  await expect(notice(page)).toBeVisible();

  await lever(page);
  await expect(notice(page)).toHaveText(
    "左リールから止めてくださいこのゲームは抽選しません",
  );
  await page.reload();
  await expect(notice(page)).toContainText("このゲームは抽選しません");
  await stops(page, "123");
  const idle = await savedGame(page);
  expect(idle).toMatchObject({ games: 3, since: 2, daily: wrong.daily });
  expect(idle.penalty ?? 0).toBe(0);
  await expect(notice(page)).toBeHidden();

  await lever(page);
  await stops(page, "123");
  await expect(notice(page)).toBeHidden();
  expect((await savedGame(page)).since).toBe(3);
});

test("セッション中は残りゲーム数を止めて1ゲーム待つ", async ({ page }) => {
  await open(page);
  await forceDetails(page, "cz", { game: "2", result: "miss", role: "miss" });
  await lever(page);
  await stops(page, "213");
  const before = await savedGame(page);
  expect(before).toMatchObject({ mode: "cz", penalty: 1 });
  const count = await page.locator("#count").innerText();
  await lever(page);
  await expect(notice(page)).toContainText("このゲームは抽選しません");
  await expect(page.locator("#count")).toHaveText(count);
  await stops(page, "123");
  expect(await savedGame(page)).toMatchObject({
    mode: "cz",
    left: before.left,
  });
  await expect(page.locator("#count")).toHaveText(count);
  await expect(notice(page)).toBeHidden();
});

test("押し順ナビのあるボーナスでは案内も抽選なしのゲームも出さない", async ({
  page,
}) => {
  await open(page, enterBonus(initial(), "bonus"));
  for (const flag of ["bell", "common", "miss"]) {
    await forceNext(page, flag);
    await lever(page);
    await stops(page, "321");
    await expect(notice(page)).toBeHidden();
  }
  const s = await savedGame(page);
  expect(s.mode).toBe("bonus");
  expect(s.penalty ?? 0).toBe(0);
});
