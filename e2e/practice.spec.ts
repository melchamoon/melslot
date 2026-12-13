import type { Page } from "@playwright/test";
import { forceNext } from "./debug.ts";
import { expect, test } from "./fixtures.ts";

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
  await page.selectOption("#moviesMode", "off");
  await page.click("#ok");
});

test("高確は通常画面。8色枠を停止時に確定し、通過後の9Gで後半に切り替え", async ({
  page,
}) => {
  const stage = page.locator("main");
  const rail = page.locator("#practiceRail");
  await play(page, "boost");
  await expect(stage).toHaveAttribute("data-zone", "normal");
  await expect(page.locator("#boost")).toHaveText("変換高確");
  await expect(rail).toBeHidden();
  await play(page, "practice16");
  await expect(stage).toHaveAttribute("data-music", "chance");
  await expect(page.locator(".lcd")).toHaveCSS(
    "background-image",
    /practice[.]jpg/,
  );
  await expect(rail.getByRole("listitem")).toHaveCount(8);
  await expect(rail.locator('[data-color=""]')).toHaveCount(8);
  for (const [flag, label] of [
    ["skillUp", "スキルアップ"],
    ["fullCombo", "フルコンボ"],
    ["excellent", "エクセレント"],
  ]) {
    await play(page, flag);
    await expect(page.locator("#practiceResult")).toContainText(label);
  }
  await page.click("#lowerPanel");
  await page.keyboard.press("3");
  await page.reload();
  for (const [i, color] of ["blue", "green", "red", ""].entries()) {
    await expect(rail.locator("span").nth(i)).toHaveAttribute(
      "data-color",
      color,
    );
  }
  await expect(rail.locator(".playing")).toHaveText("4");
  await page.keyboard.press("1");
  await page.keyboard.press("2");
  for (let i = 0; i < 4; i++) await play(page);
  await expect(rail.locator("span").last()).toHaveAttribute(
    "data-color",
    "white",
  );
  await expect(page.locator("#practiceResult")).toContainText("8G 通過");
  await page.reload();
  await expect(page.locator(".lcd")).toHaveCSS(
    "background-image",
    /frets[.]jpg/,
  );
  await page.click("#lowerPanel");
  await expect(rail.locator(".playing")).toHaveText("9");
  await expect(rail.locator("span").last()).toHaveText("16");
  await expect(rail.locator('[data-color=""]')).toHaveCount(8);
});

test("8G失敗で次の練習へ。16Gの曲を3GでクリアしてCZ", async ({ page }) => {
  await play(page, "retry16");
  for (const target of [8, 16]) {
    for (let i = 0; i < 8; i++) await play(page);
    await expect(page.locator("main")).toHaveAttribute("data-music", "songDuo");
    await expect(page.locator("#stage")).toContainText("彗星ユニゾン");
    for (const label of ["ドラム", "ギター", "ユニゾン"]) {
      await expect(page.locator("#songSteps .active")).toHaveText(label);
      await play(page);
    }
    if (target === 8) {
      await expect(page.locator("#practiceResult")).toContainText("未クリア");
      await expect(page.locator("#practiceResult")).toContainText("もう一曲");
      await expect(page.locator("#count")).toHaveText("8 / 16 G");
    }
  }
  await expect(page.locator("main")).toHaveAttribute("data-zone", "cz");
  await expect(page.locator("#practiceRail")).toBeHidden();
  await expect(page.locator("#songSteps")).toBeHidden();
});

test("高確残G、上位引き戻し、短縮天井で通常液晶の表示を変えない", async ({
  page,
}) => {
  await play(page, "boost");
  const lcd = page.locator(".lcd");
  const label = page.locator("#boost");
  const original = await lcd.innerText();
  await expect(label).toHaveText("変換高確");
  for (const [boost, returning, ceiling] of [
    [1, true, 850],
    [16, false, 250],
    [30, false, 600],
  ] as const) {
    await page.evaluate(
      (patch) => {
        const saved = JSON.parse(localStorage.getItem("melslot.v1")!);
        Object.assign(saved.s, patch);
        localStorage.setItem("melslot.v1", JSON.stringify(saved));
      },
      { boost, returning, ceiling },
    );
    await page.reload();
    await expect(label).toBeVisible();
    await expect(label).toHaveText("変換高確");
    expect(await lcd.innerText()).toEqual(original);
    await expect(lcd).not.toContainText(/残り|復帰|引き戻し|短縮|天井/);
    await expect(page.locator("#returnLight")).toHaveCount(0);
  }
});
