import type { Page } from "@playwright/test";
import { forceDetails, forceNext } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { expectMarks } from "./practice-marks.ts";

async function secondHalf(page: Page) {
  const board = page.locator("#practiceBoard");
  await expect(board.locator(":scope > *")).toHaveCount(2);
  await expect(board.getByRole("list")).toHaveCount(2);
  await expectMarks(page, 16);
  await expect(board).not.toContainText(/合計|回/);
  await expect(board.locator('[aria-label*="合計"]')).toHaveCount(0);
  const rows = await board
    .getByRole("list")
    .evaluateAll((els) => els.map((el) => el.getBoundingClientRect()));
  expect(rows[0].bottom).toBeLessThan(rows[1].top);
  expect(rows[0].width).toBeCloseTo(rows[1].width, 0);
}
async function checkpoint(page: Page, target: number) {
  const instrument = target === 8 ? "ドラム練習" : "ギター練習";
  await expect(page.locator("#stage")).toHaveText(instrument);
  await expect(page.locator("main")).toHaveAttribute("data-music", "chance");
  await expect(page.locator("#count")).toHaveText(
    target + " / " + target + " G",
  );
  await expect(page.locator("#songSteps")).toBeHidden();
  await expect(page.locator("#practiceResult")).toBeHidden();
  await expect(page.locator("#practiceRail span").last()).toHaveAttribute(
    "data-color",
    "white",
  );
  await expectMarks(page, target === 8 ? 8 : 16);
}
async function finish(page: Page) {
  for (const key of "312") await page.keyboard.press(key);
}
async function play(page: Page, flag?: string) {
  if (flag) await forceNext(page, flag);
  await page.click("#lowerPanel");
  await finish(page);
}
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.goto("/");

  await page.click("#menu");
  await page.click("#ok");
});

test("予告中は通常画面を保ち、練習に入ると前半を残して後半を表示", async ({
  page,
}) => {
  // Keep the same playthrough across the 4th, 8th and 9th in-flight saves.
  test.slow();
  const stage = page.locator("main");
  const rail = page.locator("#practiceRail");
  await play(page, "boost");
  await expect(stage).toHaveAttribute("data-zone", "normal");
  await expect(page.locator("#boost")).toHaveCount(0);
  await expect(page.locator(".lyric")).toBeVisible();
  await expect(rail).toBeHidden();
  await play(page, "practice16");
  await expect(rail).toBeHidden();
  await expect(stage).toHaveAttribute("data-music", "normal");
  await forceNext(page, "skillUp");
  await page.click("#lowerPanel");
  await expect(page.locator("#practiceResult")).toContainText("練習開始！");
  await expect(stage).toHaveAttribute("data-music", "chance");
  await expect(page.locator("#stage")).toHaveText("ドラム練習");
  await expect(page.locator(".lcd")).toHaveCSS(
    "background-image",
    /practice[.]jpg/,
  );
  const previous = page.locator("#practicePrevious");
  await expect(previous).toBeHidden();
  await expect(page.locator("#practiceTotal")).toHaveCount(0);
  await expectMarks(page, 8);
  await expect(page.locator("#count")).toHaveText("1 / 8 G");
  await expect(rail.locator('[data-color=""]')).toHaveCount(8);
  await finish(page);
  await expect(page.locator("#practiceResult")).toContainText("いい音！");
  for (const [flag, label] of [
    ["fullCombo", "ノッてきた！"],
    ["excellent", "今のすごい！"],
  ]) {
    await play(page, flag);
    await expect(page.locator("#practiceResult")).toContainText(label);
  }
  // A natural miss lights white. A strong role always lights red.
  await forceNext(page, "strong");
  await page.click("#lowerPanel");
  await page.keyboard.press("3");
  await page.reload({ waitUntil: "domcontentloaded" });
  for (const [i, color] of ["blue", "green", "red", ""].entries()) {
    await expect(rail.locator("span").nth(i)).toHaveAttribute(
      "data-color",
      color,
    );
  }
  await expectMarks(page, 8);
  await expect(rail.locator("span").nth(3)).toHaveClass(/playing/);
  await expect(rail.locator(".playing")).toHaveAccessibleName(/4番.*練習中/);
  await expect(page.locator("#count")).toHaveText("4 / 8 G");
  await page.keyboard.press("1");
  await page.keyboard.press("2");
  for (let i = 0; i < 3; i++) await play(page, "strong");
  await expect(page.locator("#count")).toHaveText("7 / 8 G");
  await expect(previous).toBeHidden();
  await expect(rail.locator("span").last()).toHaveAttribute("data-color", "");
  await page.click("#lowerPanel");
  await expect(page.locator("#count")).toHaveText("8 / 16 G");
  await expect(rail.locator(".playing")).toHaveCount(0);
  await expect(previous.locator("span")).toHaveText(Array(8).fill(""));
  await expect(previous.locator("span").last()).toHaveAttribute(
    "data-color",
    "white",
  );
  await expect(rail.locator('span[data-color=""]')).toHaveCount(8);
  await secondHalf(page);
  await expect(page.locator("#stage")).toHaveText("ギター練習");
  await expect(page.locator("#practiceResult b")).toHaveText("練習続行！");
  await expect(page.locator("#practiceResult span")).toBeHidden();
  await expect(page.locator("#practiceResult span")).toBeEmpty();
  await expect(page.locator("#practiceResult")).not.toContainText(
    /前兆|[0-9]+\s*G/,
  );
  await page.keyboard.press("1");
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator("#count")).toHaveText("8 / 16 G");
  await secondHalf(page);
  await page.keyboard.press("2");
  await page.keyboard.press("3");
  await expect(page.locator(".lcd > .lyric")).toBeEmpty();
  await expect(page.locator(".lcd")).toHaveCSS(
    "background-image",
    /frets[.]jpg/,
  );
  await forceNext(page, "strong");
  await page.click("#lowerPanel");
  await expect(rail.locator("span").first()).toHaveClass(/playing/);
  await expect(rail.locator(".playing")).toHaveAccessibleName(/9番.*練習中/);
  await expect(page.locator("#count")).toHaveText("9 / 16 G");
  await expectMarks(page, 16);
  await expect(rail.locator('[data-color=""]')).toHaveCount(8);
  await page.keyboard.press("2");
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(rail.locator("span").first()).toHaveClass(/playing/);
  await expect(rail.locator(".playing")).toHaveAccessibleName(/9番.*練習中/);
  await expect(page.locator("#count")).toHaveText("9 / 16 G");
  await secondHalf(page);
  await page.keyboard.press("1");
  await page.keyboard.press("3");
  await expect(rail.locator("span").first()).toHaveAttribute(
    "data-color",
    "red",
  );
  const first = previous.locator("span");
  for (const [i, color] of [
    "blue",
    "green",
    "red",
    "red",
    "red",
    "red",
    "red",
    "white",
  ].entries())
    await expect(first.nth(i)).toHaveAttribute("data-color", color);
});

test("8G失敗で次の練習へ。16Gの曲を3GでクリアしてCZ", async ({ page }) => {
  // Both songs and all eight reloads must use the original retry result.
  test.slow();
  await page.setViewportSize({ width: 320, height: 568 });
  await play(page, "retry16");
  const previous = page.locator("#practicePrevious");
  for (const target of [8, 16]) {
    // A natural miss lights white. A strong role always lights red.
    await forceNext(page, "strong");
    await page.click("#lowerPanel");
    if (target === 16) {
      await expect(page.locator("#practiceResult")).toBeHidden();
      await expect(page.locator("#failure b")).toHaveText("もう一歩…");
      await expect(page.locator("#failure")).not.toContainText("もう一回");
      await expect(page.locator(".retry-cut")).toHaveCount(0);
      await expect(page.locator(".lcd > .lyric")).toBeEmpty();
      await expect(page.locator("#suspense")).toBeHidden();
      await expect(page.locator("#count")).toHaveText("9 / 16 G");
      await secondHalf(page);
      await expect(previous.locator('[data-color="red"]')).toHaveCount(7);
      await expect(page.locator('#practiceRail [data-color=""]')).toHaveCount(
        8,
      );
    }
    await finish(page);
    if (target === 16) {
      await page.reload({ waitUntil: "domcontentloaded" });
      await expect(page.locator("#failure b")).toHaveText("もう一歩…");
      await expect(page.locator("#failure")).not.toContainText("もう一回");
      await expect(page.locator("#practiceResult")).toBeHidden();
      await secondHalf(page);
      // The restored card still announces the second half exactly once.
      await forceNext(page, "strong");
      await page.click("#lowerPanel");
      const cut = page.locator(".retry-cut");
      await expect(cut).toHaveText("ギター練習もう一回！");
      await expect(cut.locator(".st-last-cut")).toHaveCount(1);
      await expect(cut.locator(".st-last-cut")).toHaveAttribute(
        "data-cut",
        "normal",
      );
      await expect(cut.locator(".st-last-cut")).toHaveAttribute(
        "data-face",
        "string",
      );
      await expect(page.locator("#failure")).toHaveCount(0);
      await expect(page.locator("#practiceResult")).toBeHidden();
      await finish(page);
      await expect(page.locator(".retry-cut, .st-last-cut")).toHaveCount(0);
      await expect(page.locator("#count")).toHaveText("10 / 16 G");
    }
    for (let i = target === 16 ? 2 : 1; i < 7; i++) await play(page, "strong");
    await expect(page.locator("#count")).toHaveText(
      target - 1 + " / " + target + " G",
    );
    await expect(page.locator("#stage")).toContainText("練習");
    await expect(page.locator("#practiceResult")).toContainText(
      target === 8 ? "今のすごい！" : "鳥肌立った！",
    );
    await expect(page.locator("#songSteps")).toBeHidden();
    await expectMarks(page, target === 8 ? 8 : 16);
    await page.click("#lowerPanel");
    await checkpoint(page, target);
    await page.keyboard.press("3");
    await page.reload({ waitUntil: "domcontentloaded" });
    await checkpoint(page, target);
    await page.keyboard.press("1");
    await page.keyboard.press("2");
    await checkpoint(page, target);
    await page.reload({ waitUntil: "domcontentloaded" });
    await checkpoint(page, target);
    await page.click("#lowerPanel");
    await expect(page.locator("main")).toHaveAttribute("data-music", "songDuo");
    await expect(page.locator("#stage")).toContainText("彗星ユニゾン");
    await expect(page.locator("#count")).toHaveText("残り 3 G");
    await expect(page.locator("#songSteps .active")).toHaveText("ドラム");
    await expect(page.locator(".spinning")).toHaveCount(3);
    if (target === 8) await expect(previous).toBeHidden();
    else {
      await page.reload({ waitUntil: "domcontentloaded" });
      await secondHalf(page);
      await page.evaluate(() => document.fonts.ready);
      await expect(previous.locator('[data-color="red"]')).toHaveCount(7);
      await expect(
        page.locator('#practiceRail [data-color="red"]'),
      ).toHaveCount(7);
      const white = page.locator('#practiceBoard [data-color="white"]');
      await expect(white).toHaveCount(2);
      await expect(white.first()).toHaveAccessibleName(/^8番/);
      await expect(white.last()).toHaveAccessibleName(/^16番.*セッション柄/);
      const board = await page.locator("#practiceBoard").boundingBox();
      const progress = await page.locator("#songSteps").boundingBox();
      const words = await page.locator(".lyric").boundingBox();
      expect(
        board &&
          progress &&
          words &&
          progress.y + progress.height < words.y &&
          words.y + words.height < board.y,
      ).toBe(true);
    }
    for (const label of ["ドラム", "ギター", "ユニゾン"]) {
      if (label !== "ドラム") await page.click("#lowerPanel");
      await expect(page.locator("#songSteps .active")).toHaveText(label);
      await finish(page);
    }
    await expect(page.locator("#suspense")).toHaveText("最後の一音は…!?");
    await expect(page.locator("#practiceResult")).toBeHidden();
    await expect(page.locator("#songSteps")).toBeHidden();
    await expect(page.locator(".lyric")).toBeEmpty();
    await expect(page.locator("#stage")).toContainText("彗星ユニゾン");
    await expect(page.locator("#count")).toHaveText("3 / 3 G");
    if (target === 8) await expect(previous).toBeHidden();
    else await secondHalf(page);
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator("#suspense")).toHaveText("最後の一音は…!?");
    await expect(page.locator("#suspense")).toBeVisible();
  }
  await page.click("#lowerPanel");
  await expect(page.locator("#suspense")).toBeHidden();
  await expect(page.locator("main")).toHaveAttribute("data-zone", "cz");
  await expect(page.locator("#practiceRail")).toBeHidden();
  await expect(page.locator("#songSteps")).toBeHidden();
});

test("特訓場でも残り回数、上位引き戻し、短縮天井を明かさない", async ({
  page,
}) => {
  await forceDetails(page, "boost", { boostPhase: "stage", boost: "20" });
  await play(page);
  const lcd = page.locator(".lcd");
  await expect(page.locator("#stage")).toHaveText("秘密の特訓場");
  const original = await lcd.innerText();
  for (const [boost, returning, ceiling] of [
    [1, true, 850],
    [16, false, 250],
    [30, false, 600],
  ] as const) {
    await page.evaluate(
      (patch) => {
        const saved = JSON.parse(window.testSave.getItem("melslot.v3")!);
        Object.assign(saved.s, patch);
        window.testSave.setItem("melslot.v3", JSON.stringify(saved));
      },
      { boost, returning, ceiling },
    );
    await page.reload();
    await expect(page.locator("#stage")).toHaveText("秘密の特訓場");
    await expect(lcd).not.toContainText("高確中");
    expect(await lcd.innerText()).toEqual(original);
    await expect(lcd).not.toContainText(/残り|復帰|引き戻し|短縮|天井/);
    await expect(page.locator("#returnLight")).toHaveCount(0);
  }
});

test("7Gの札はBET・再読込でも維持。8Gを終えた次のレバーで選曲し、失敗後も次のレバーで通常へ戻る", async ({
  page,
}) => {
  await forceDetails(page, "fail8", { game: "7", track: "guitar", hint: "2" });
  await play(page);
  await play(page);
  const label = page.locator("#practiceResult");
  const stage = page.locator("#stage");
  await expect(label).toContainText("ノッてきた！");
  await page.click("#menu");
  await page.click("#ok");
  await page.keyboard.press("b");
  await page.reload();
  await expect(stage).toContainText("ドラム練習");
  await expect(label).toContainText("ノッてきた！");
  await expect(page.locator("#count")).toHaveText("7 / 8 G");
  const coins = await page.locator("#coins").innerText();
  await page.click("#lowerPanel");
  await expect(page.locator("#coins")).toHaveText(coins);
  await checkpoint(page, 8);
  await finish(page);
  await checkpoint(page, 8);
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "start",
  );
  await page.keyboard.press("b");
  await page.reload();
  await checkpoint(page, 8);
  await page.click("#lowerPanel");
  await expect(stage).toContainText("群青リフレイン");
  await expect(page.locator("#count")).toHaveText("残り 3 G");
  await finish(page);
  await page.click("#menu");
  await page.click("#ok");
  for (let i = 0; i < 2; i++) await play(page);
  const suspense = page.locator("#suspense");
  await expect(suspense).toHaveText("最後の一音は…!?");
  await expect(label).toBeHidden();
  await expect(stage).toContainText("群青リフレイン");
  await page.click("#menu");
  await page.click("#ok");
  await page.keyboard.press("b");
  await expect(suspense).toBeVisible();
  await page.reload();
  await expect(suspense).toBeVisible();
  await expect(page.locator("#failure")).toBeHidden();
  await page.click("#lowerPanel");
  await expect(suspense).toBeHidden();
  await expect(page.locator("#failure b")).toHaveText("もう一歩…");
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(stage).not.toContainText("群青リフレイン");
  await expect(page.locator("#practiceBoard")).toBeHidden();
  await expect(page.locator("main")).toHaveAttribute("data-zone", "normal");
});
