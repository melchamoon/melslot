import { pauseAwardClock, finishReveal } from "./award-controls.ts";
import { productionURL } from "./ports.ts";
import { productionSetting } from "../src/engine/rules.ts";
import { reelWait } from "../src/reel-wait.ts";
import { sevenLanding, sevenHold } from "../src/reveal-timing.ts";
import { initial } from "../src/engine/game.ts";
import { expect, test } from "./fixtures.ts";
import { openDebug } from "./debug.ts";
import { savedGame, seedSave } from "./save.ts";

test("100Gの第3停止で一度だけ参拝し、両画面を復元。次のレバーで夜の公園へ", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await seedSave(
    page,
    {
      s: { ...initial(), games: 99, since: 99, setting: productionSetting },
      sound: false,
    },
    0.98,
  );
  await page.goto(productionURL);
  await expect(page.locator("#previewShrine")).toHaveCount(0);
  const dialog = page.getByRole("dialog", { name: "めるちゃも神社" });
  const pray = dialog.getByRole("button", { name: "おいのりする" });
  const back = dialog.getByRole("button", { name: "遊技に戻る" });
  await page.keyboard.press("Space");
  for (const key of "12") await page.keyboard.press(key);
  await expect(dialog).toHaveCount(0);
  await page.keyboard.press("3");
  await expect(pray).toBeVisible();
  await expect(dialog).not.toContainText(/赤7|ボーナス|当選|公園|確定/);
  await page.keyboard.press("Escape");
  await page.keyboard.press("b");
  await expect(pray).toBeVisible();
  expect(await savedGame(page)).toMatchObject({
    games: 100,
    since: 100,
    spin: null,
    bet: false,
    shrine: { step: "prayer" },
  });
  await page.reload();
  await expect(pray).toBeVisible();
  const frame = page.locator("#shrine .panel");
  const cabinet = page.locator("main");
  const bounds = await frame.boundingBox();
  const machine = await cabinet.boundingBox();
  expect(bounds!.width / machine!.width).toBeCloseTo(0.9, 2);
  expect(bounds!.x).toBeGreaterThan(machine!.x);
  expect(bounds!.x + bounds!.width).toBeLessThan(machine!.x + machine!.width);
  await expect(dialog.locator(".house")).not.toHaveJSProperty(
    "naturalWidth",
    0,
  );
  await pray.click();
  await expect(back).toBeVisible();
  await expect(dialog.getByText("めるちゃも神", { exact: true })).toBeVisible();
  await page.reload();
  await expect(back).toBeVisible();
  await expect(dialog).not.toHaveAttribute("data-flash", "");
  await expect(dialog.locator(".mel")).not.toHaveJSProperty("naturalWidth", 0);
  await back.click();
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await expect(dialog).toHaveCount(0);
  await page.keyboard.press("Space");
  await expect(page.locator("#stage")).toHaveText("夜の公園");
  await expect(page.locator("#count")).toHaveText("101 G");
  for (const key of "123") await page.keyboard.press(key);
  expect(await savedGame(page)).toMatchObject({
    games: 101,
    shrine: { step: "blessed" },
    park: { gate: 101 },
  });
});

test("台の試写は回転途中でも繰り返せ、保存中の遊技は変えない", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.keyboard.press("Space");
  await page.keyboard.press("1");
  const before = await savedGame(page);
  expect(before.spin?.stopped).toEqual([0]);
  for (let i = 0; i < 2; i++) {
    await openDebug(page, "run");
    await page.click("#previewShrine");
    await page.click("#shrine-pray");
    await page.click("#shrine-back");
    await expect(page.locator("#shrine")).toBeHidden();
    expect(await savedGame(page)).toEqual(before);
  }
  for (const key of "23") await page.keyboard.press(key);
  expect((await savedGame(page)).games).toBe(1);
});

test("本番の残り0Gでドラムから1パートずつ突破し、復元後もユニゾンで成功して赤7シングルが揃う", async ({
  page,
}) => {
  await pauseAwardClock(page);
  await seedSave(
    page,
    {
      s: {
        ...initial(),
        setting: productionSetting,
        mode: "cz",
        games: 148,
        since: 148,
        cz: 1,
        left: 0,
        run: { part: 0, clear: false, locked: false, drive: false },
        shrine: { step: "blessed", since: 100 },
      },
      sound: false,
    },
    0.98,
  );
  await page.goto(productionURL);
  const pull = () => page.keyboard.press("Space");
  const current = page.locator(".performance [data-current]");
  const parts = ["ドラム", "ギター", "掛け合い", "ユニゾン"];
  for (const [i, name] of parts.entries()) {
    await pull();
    await expect(current).toHaveText(name);
    if (i) await expect(page.locator(".session-answer")).toHaveText("突破！");
    await expect(page.locator("#count")).toHaveText("残り 0 G");
    await page.keyboard.press("1");
    if (i === 1 || i === 3) {
      await page.reload();
      await expect(current).toHaveText(name);
    }
    for (const key of "23") await page.keyboard.press(key);
    if (i < 3) {
      expect(await savedGame(page)).toMatchObject({
        mode: "cz",
        left: 0,
        run: { part: i, clear: true },
        verdict: null,
        at: 0,
        hits: 0,
      });
      await page.clock.fastForward(reelWait);
    }
  }
  const win = await savedGame(page);
  expect(win.shrine).toBeUndefined();
  expect(win.verdict).toMatchObject({ kind: "judge", session: { kind: "cz" } });
  await pull();
  await finishReveal(page, "paused");
  await expect(page.locator("#awardArt[data-session-win]")).toContainText(
    "ボーナス確定",
  );
  for (const key of "123") await page.keyboard.press(key);
  await pull();
  await expect(page.locator("#judgeView")).toHaveAttribute(
    "data-step",
    "ready",
  );
  await page.reload();
  await page.evaluate(() => {
    Math.random = () => 0.01;
  });
  await pull();
  await page.clock.runFor(sevenLanding.bonus + sevenHold);
  await expect(page.locator("#judgeView")).toHaveAttribute(
    "data-step",
    "seven",
  );
  await expect(page.locator("#judgeView")).toHaveAttribute(
    "data-kind",
    "bonus",
  );
  expect((await savedGame(page)).hits).toBe(1);
});
