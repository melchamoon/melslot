import { expect, test } from "./fixtures.ts";
import type { Page } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import { progress } from "../src/skills/progress.ts";
import { forceDetails, forceNext } from "./debug.ts";
import { savedGame, seedSave } from "./save.ts";
import { productionURL } from "./ports.ts";

async function init(page: Page, prod = false) {
  const s = initial();
  s.games = 6500;
  s.at = 1;
  s.setting = 6;
  const p = progress(s);
  p.introduced = true;
  p.levels = { autoPlay: 2, waitCut: 5 };
  await seedSave(page, { s, sound: false }, 0.98);
  await page.goto(prod ? productionURL : "/");
}
async function configure(page: Page, ...stops: string[]) {
  await page.click("#spinSettings");
  for (const id of stops)
    await page.locator(`#spinOptions input[value="${id}"]`).check();
  await page.click("#spinApply");
  await expect(page.locator("#panel")).toBeHidden();
}

test("初期設定の倍速はリールを回し、演出オフは停止条件と別に保存する", async ({
  page,
}) => {
  await init(page, true);
  await page.click("#spinRate");
  await page.click("#spinRun");
  await expect(page.locator(".spinning").first()).toBeVisible();
  await page.click("#spinSettings");
  await expect(page.locator("#spinSkipEffects")).not.toBeChecked();
  await page.check("#spinSkipEffects");
  await page.check('#spinOptions input[value="bonus"]');
  await page.click("#spinClear");
  await expect(page.locator("#spinSkipEffects")).toBeChecked();
  await page.click("#spinApply");
  await page.reload();
  await page.click("#spinSettings");
  await expect(page.locator("#spinSkipEffects")).toBeChecked();
  await expect(page.locator(".stop-list :checked")).toHaveCount(0);
  await page.uncheck("#spinSkipEffects");
  await page.click("#spinApply");
  expect((await savedGame(page)).skills?.autoSkipEffects).toBeUndefined();
});

test("等速の演出オフでもボーナスの告知は回転開始前に止める", async ({
  page,
}) => {
  await init(page);
  await page.click("#spinSettings");
  await page.check("#spinSkipEffects");
  await page.check('#spinOptions input[value="bonus"]');
  await page.click("#spinApply");
  await forceDetails(page, "judge", { kind: "bonus", premiere: "none" });
  await page.click("#spinRun");
  await expect(page.locator("#spinRun")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await expect(page.locator(".frame[data-jackpot]")).toBeVisible();
  const s = await savedGame(page);
  expect(s.games).toBe(6501);
  expect(s.spin?.stopped).toEqual([]);
});

test("停止設定を保存でき、最小化すると展開ボタンだけを残してオートを継続する", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await init(page, true);
  await configure(page, "bonus", "premium");
  await page.click("#spinRate");
  await page.click("#spinRun");
  await page.click("#spinFold");
  await expect(
    page.locator("#spinRun,#spinRate,#spinSettings").filter({ visible: true }),
  ).toHaveCount(0);
  await expect(page.locator("#spinRun")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const before = (await savedGame(page)).games;
  await expect
    .poll(async () => (await savedGame(page)).games)
    .toBeGreaterThan(before);
  await page.reload();
  await expect(page.locator("#spinFold")).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  await expect(page.locator("#spinRun")).toBeHidden();
  await expect(page.locator("#spinControls button:visible")).toHaveCount(1);
  const cabinet = await page.locator("#cabinet").boundingBox();
  const handle = await page.locator("#spinFold").boundingBox();
  expect(handle!.x).toBeCloseTo(cabinet!.x, 0);
  expect(handle!.width).toBeLessThan(cabinet!.width * 0.1);
  await page.click("#spinFold");
  await expect(page.locator("#spinRun")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await expect(page.locator("#spinSettings")).toHaveAttribute(
    "data-configured",
    "",
  );
  await page.click("#spinSettings");
  await expect(page.locator("#spinOptions :checked")).toHaveCount(2);
  await expect(page.locator("#spinOptions .stop-list label")).toHaveText([
    "ボーナス当選",
    "プレミア演出",
    "セッション突入",
    "RUSH突入",
    "上乗せステージ突入",
  ]);
  await expect(page.locator("#spinOptions small, #spinOptions p")).toHaveCount(
    0,
  );
  await page.click("#spinClear");
  await page.click("#ok");
  await page.click("#spinSettings");
  await expect(page.locator("#spinOptions :checked")).toHaveCount(2);
  await page.click("#spinClear");
  await page.click("#spinApply");
  await page.reload();
  await expect(page.locator("#spinSettings")).toBeVisible();
  await expect(page.locator("#spinSettings")).not.toHaveAttribute(
    "data-configured",
    "",
  );
  expect((await savedGame(page)).skills?.autoStops).toBeUndefined();
});

for (const [speed, premiere, kind] of [
  [1, "none", "bonus"],
  [2, "none", "bonus"],
  [2, "studio", "double"],
] as const)
  test(`ボーナス当選を選ぶと×${speed}で${premiere === "none" ? "通常" : "プレミア"}告知の逆回転から止まり、再開後は赤7を消化する`, async ({
    page,
  }) => {
    await init(page);
    await configure(page, "bonus");
    await forceDetails(page, "judge", { kind, premiere });
    if (speed > 1) await page.click("#spinRate");
    await page.click("#spinRun");
    await expect(page.locator("#spinRun")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    await expect(page.locator(".frame[data-jackpot]")).toBeVisible();
    await expect(page.locator("#awardArt[data-confirmed] strong")).toHaveText(
      "ボーナス確定",
    );
    if (premiere !== "none")
      await expect(page.locator(".award-premiere[data-ready]")).toHaveAttribute(
        "data-premiere",
        premiere,
      );
    const s = await savedGame(page);
    expect(s.games).toBe(6501);
    expect(s.spin?.stopped).toEqual([]);
    expect(s.judge?.step).toBe("win");
    expect(s.judge?.kind).toBeUndefined();
    await page.click("#spinRun");
    await expect
      .poll(async () => (await savedGame(page)).games, { timeout: 12000 })
      .toBeGreaterThan(6502);
    expect((await savedGame(page)).bonusType).toBe(kind);
    await expect(page.locator("#spinRun")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

test("プレミア演出だけを選ぶと高速オートがパロディ1G目で止まる", async ({
  page,
}) => {
  await init(page);
  await configure(page, "premium");
  await forceNext(page, "middleCherry");
  await page.click("#spinRate");
  await page.click("#spinRun");
  await page.click("#spinFold");
  await expect(page.locator("#spinRun")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await expect(page.locator("#spinRun")).toBeHidden();
  await expect(page.locator("#spinFold")).toBeVisible();
  const s = await savedGame(page);
  expect(s.parody?.turn).toBe(1);
  expect(s.spin?.role).toBe("middleCherry");
  expect(s.spin?.stopped).toEqual([]);
});

test("上乗せステージ突入を選ぶと通常の告知を通過してDUAL DRIVE突入で止まる", async ({
  page,
}) => {
  await init(page);
  await configure(page, "drive");
  await forceNext(page, "legend");
  await page.click("#spinRate");
  await page.click("#spinRun");
  await expect(page.locator("#spinRun")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  const s = await savedGame(page);
  expect(s.mode).toBe("legend");
  expect(s.spin).toBeNull();
  expect(s.judge).toBeNull();
  expect(s.games).toBe(6502);
  await expect(page.locator("#cabinet")).not.toHaveAttribute("data-calm", "");
});

test("フィナーレの途中で倍速にしても動画とリールが進みRUSHに戻る", async ({
  page,
}) => {
  await init(page);
  await forceNext(page, "finale");
  await page.click("#spinRun");
  const film = page.locator(".lcd>video");
  await expect(film).toBeVisible({ timeout: 8000 });
  await page.click("#spinRate");
  await expect(film).toBeVisible();
  await expect
    .poll(async () => (await savedGame(page)).mode, { timeout: 12000 })
    .toBe("rush");
  await expect(page.locator("#spinRun")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(film).toBeHidden();
});

test("最小化中も下部パネルの手動操作で高速オートを止めて1回だけレバーを入れる", async ({
  page,
}) => {
  await init(page, true);
  await page.click("#spinSettings");
  await page.check("#spinSkipEffects");
  await page.click("#spinApply");
  await page.reload();
  await page.click("#spinRate");
  await page.click("#spinRun");
  await page.click("#spinFold");
  await expect
    .poll(async () => (await savedGame(page)).games)
    .toBeGreaterThan(6500);
  await page.click("#lowerPanel");
  await expect(page.locator("#spinRun")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  const s = await savedGame(page);
  expect(s.spin?.stopped).toEqual([]);
  await page.click("#spinFold");
  await expect(page.locator("#spinRate")).toHaveText("×2");
  await expect(page.locator("#spinRun")).toBeVisible();
  await page.keyboard.press("1");
  expect((await savedGame(page)).spin?.stopped).toEqual([0]);
});

test("手動のレバー・リール・停止ボタンとキー操作をその場で受け付けオートを解除", async ({
  page,
}) => {
  await init(page, true);
  const run = page.locator("#spinRun");
  const manual = async (action: () => Promise<unknown>) => {
    await run.click();
    await expect(run).toHaveAttribute("aria-pressed", "true");
    await action();
    await expect(run).toHaveAttribute("aria-pressed", "false");
  };
  await manual(() => page.keyboard.press("b"));
  expect((await savedGame(page)).bet).toBe(true);
  await manual(() => page.click("#lever"));
  expect((await savedGame(page)).spin?.stopped).toEqual([]);
  await manual(() => page.locator(".reel").first().click());
  expect((await savedGame(page)).spin?.stopped).toEqual([0]);
  await manual(() => page.locator(".stops button").nth(1).click());
  expect((await savedGame(page)).spin?.stopped).toEqual([0, 1]);
  await manual(() => page.keyboard.press("3"));
  expect((await savedGame(page)).games).toBe(6501);
  await manual(() => page.keyboard.press("Space"));
  expect((await savedGame(page)).spin?.stopped).toEqual([]);
});

for (const [speed, premiere] of [
  [1, "studio"],
  [2, "studio"],
  [2, "none"],
] as const)
  test(`プレミア演出と上乗せステージ突入のみONなら${premiere === "none" ? "通常" : "プレミア"}告知の赤7ダブルを×${speed}で消化する`, async ({
    page,
  }) => {
    await init(page);
    await configure(page, "premium", "drive");
    await forceDetails(page, "judge", { kind: "double", premiere });
    if (speed > 1) await page.click("#spinRate");
    await page.click("#spinRun");
    await expect
      .poll(async () => (await savedGame(page)).games, { timeout: 18000 })
      .toBeGreaterThan(6503);
    const s = await savedGame(page);
    expect(s.bonusType).toBe("double");
    expect(s.judge).toBeNull();
    await expect(page.locator("#spinRun")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

async function forceUpperBlue(page: Page) {
  await forceDetails(page, "top", {
    phase: "main",
    hold: "judge",
    kind: "blue",
    premiere: "none",
    holdTotal: "2",
    move: "2",
  });
}

for (const upper of [false, true])
  test(`上乗せステージ突入で${upper ? "上位×2" : "通常×1"}の青7演出を見せ、最初の上乗せを手動で始められる`, async ({
    page,
  }) => {
    await init(page);
    await configure(page, "premium", "drive");
    if (upper) {
      await forceUpperBlue(page);
      await page.click("#spinRate");
    } else {
      await forceDetails(page, "judge", { kind: "blue", premiere: "studio" });
    }
    await page.click("#spinRun");
    await expect(page.locator("#spinRun")).toHaveAttribute(
      "aria-pressed",
      "false",
      { timeout: 15000 },
    );
    const s = await savedGame(page);
    expect(s.upper).toBe(upper);
    expect(s.judge).toMatchObject({ step: "seven", kind: "blue" });
    expect(s.spin).toBeNull();
    expect(s.amount).toBeNull();
    await expect(page.locator(".lcd > .blue-montage")).toBeVisible();
    await expect(page.locator("#lowerPanel")).toBeEnabled({ timeout: 8000 });
    await expect(page.locator(".frame")).toHaveAttribute("data-seven", "blue");
    await page.click("#lowerPanel");
    const next = await savedGame(page);
    expect(next.amount).toMatchObject({ kind: "blue", games: 0, value: 0 });
    expect(next.spin?.stopped).toEqual([]);
  });

test("上位ライブRUSHの青7でプレミア演出指定の高速オートが止まらない", async ({
  page,
}) => {
  await init(page);
  await configure(page, "premium");
  await forceUpperBlue(page);
  await page.click("#spinRate");
  await page.click("#spinRun");
  await expect
    .poll(async () => (await savedGame(page)).bonusType, { timeout: 10000 })
    .toBe("blue");
  const s = await savedGame(page);
  expect(s.upper).toBe(true);
  await expect(page.locator("#spinRun")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect
    .poll(async () => (await savedGame(page)).games)
    .toBeGreaterThan(s.games);
});
