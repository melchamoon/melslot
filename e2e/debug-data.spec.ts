import { test, expect } from "./fixtures.ts";
import { initial } from "../src/engine/game.ts";
import { startingMedals } from "../src/engine/medals.ts";
import { fallback, key } from "../src/storage.ts";
import { openDebug, choose } from "./debug.ts";
import { savedGame, seedSave } from "./save.ts";

test("総回転数だけを追加し、200Gの解放を経て250Gで目押しを取得できる", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await openDebug(page, "run");
  await page.click("#addGames");
  const field = page.locator("#gameAmount");
  for (const value of ["", "0", "-1", "0.5", "1e2", "99999999999999999999"]) {
    await field.fill(value);
    await expect(page.locator("#applyGames")).toBeDisabled();
  }
  await field.fill("199");
  await expect(page.locator("#nextGames")).toHaveText("0G → 199G");
  await page.click("#applyGames");
  await expect(page.locator("#panel")).toBeHidden();
  await expect(page.locator("#skills")).toBeHidden();
  await openDebug(page, "run");
  await page.click("#addGames");
  await field.fill("1");
  await page.click("#applyGames");
  await page.click("#skillOpen");
  await page.click('[data-id="waitCut"]');
  await page.click('[data-do="buy"]');
  await page.click("#ok");
  await openDebug(page, "run");
  await page.click("#addGames");
  await page.click('[data-games="50"]');
  await expect(page.locator("#nextGames")).toHaveText("200G → 250G");
  await page.click("#applyGames");
  await page.reload();
  await page.click("#skills");
  await page.click('[data-id="autoAim"]');
  await page.click('[data-do="buy"]');
  await expect
    .poll(() => savedGame(page))
    .toMatchObject({
      games: 250,
      since: 0,
      totalIn: 0,
      totalOut: 0,
      coins: startingMedals,
      history: [],
      meters: {},
      skills: { levels: { waitCut: 1, autoAim: 1 } },
    });
});

test("完全リセットは確認後に本体と予備セーブを初期化し、他の保存データには触れない", async ({
  page,
}) => {
  await seedSave(
    page,
    {
      s: { ...initial(), games: 175, since: 40, at: 1, coins: 734, setting: 7 },
      sound: false,
    },
    0.98,
  );
  await page.goto("/");
  await openDebug(page, "run");
  await page.click("#unlockSkills");
  await openDebug(page, "run");
  await choose(page, "reelWait", 1000);
  await page.evaluate(() => localStorage.setItem("unrelated", "untouched"));
  await page.click("#resetData");
  await expect(page.locator("#cancelDataReset")).toBeFocused();
  await page.click("#cancelDataReset");
  expect(await savedGame(page)).toMatchObject({
    games: 175,
    coins: 734,
    setting: 7,
    skills: { levels: { autoAim: 1 } },
  });
  await openDebug(page, "run");
  await page.click("#resetData");
  await Promise.all([
    page.waitForEvent("load"),
    page.click("#confirmDataReset"),
  ]);
  await expect(page.locator("#debugPanel")).toBeAttached();
  await expect(page.locator("#skills")).toBeHidden();
  const fresh = await savedGame(page);
  expect(fresh).toMatchObject({
    games: 0,
    at: 0,
    setting: 1,
    since: 0,
    coins: startingMedals,
    loan: 0,
    history: [],
    mode: "normal",
  });
  expect(fresh.skills).toBeUndefined();
  const saved = await page.evaluate(
    (keys) => ({
      backup: window.testSave.getItem(keys.fallback),
      current: window.testSave.getItem(keys.key),
      other: localStorage.getItem("unrelated"),
      selection: sessionStorage.getItem("mel.debug.selection"),
      wait: localStorage.getItem("mel.debug.wait"),
    }),
    { key, fallback },
  );
  expect(saved.backup).toEqual(saved.current);
  expect(saved.other).toBe("untouched");
  expect(saved.selection).toBeNull();
  expect(saved.wait).not.toEqual("1000");
  await openDebug(page, "run");
  await page.click("#addGames");
  await page.click("#applyGames");
  await expect(page.locator("#skillIntro")).toBeVisible();
});
