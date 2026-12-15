import type { Page } from "@playwright/test";
import { forceDetails } from "./debug.ts";
import { expect, test } from "./fixtures.ts";

async function question(page: Page) {
  const card = page.locator("#suspense");
  await expect(card).toBeVisible();
  await expect(page.locator("#at")).toHaveText("0");
  await expect(page.locator("#hits")).toHaveText("0");
  await expect(page.locator(".lyric")).toBeEmpty();
  await expect(page.locator("#event")).toBeEmpty();
  await expect(page.locator("#phrase")).toHaveCount(0);
  await expect(page.locator("#awardArt")).toBeHidden();
  await expect(page.locator("#failure")).toBeHidden();
  await expect(page.locator(".light-guide")).toHaveCount(0);
  await expect(page.locator(".lcd > video")).toBeHidden();
  const text = await page.locator(".lcd").innerText();
  expect(text).not.toMatch(/失敗|確定|成功|クリア|BONUS|V獲得|スタンプ/);
  return text;
}
async function end(page: Page) {
  await page.click("#lowerPanel");
  for (const key of "123") await page.keyboard.press(key);
}
test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => {
    Math.random = () => 0.95;
  });
  await page.goto("/");
});

test("CZ最終Gの当たりとハズレは同じ煽り。復元まで維持し、下パネルのBETで分岐", async ({
  page,
}, info) => {
  let previous = "";
  for (const result of ["miss", "now"]) {
    if (previous) {
      await page.evaluate(() => localStorage.clear());
      await page.reload();
    }
    await forceDetails(page, "cz", {
      game: "8",
      result,
      role: "miss",
      // The last game always freezes. The same color keeps both alike.
      freeze: "blue",
    });
    await end(page);
    const text = await question(page);
    if (previous) expect(text).toBe(previous);
    previous = text;
    await expect(page.locator("#suspense")).toHaveText("音は重なるか…!?");
    await page.click("#menu");
    await page.click("#ok");
    await expect(page.locator("#coins")).toHaveText("497");
    await page.reload();
    expect(await question(page)).toBe(text);
    await page
      .locator(".lcd")
      .screenshot({ path: info.outputPath("wait-" + result + ".png") });
    await page.click("#lowerPanel");
    await expect(page.locator("#coins")).toHaveText("494");
    await expect(page.locator(".spinning")).toHaveCount(0);
    const card = page.locator(result === "now" ? "#awardArt" : "#failure");
    await expect(card).toContainText(
      result === "now" ? "プロローグBONUS" : "セッション失敗",
    );
    await page.reload();
    await expect(card).toBeVisible();
    await page.click("#lowerPanel");
    await expect(page.locator("#coins")).toHaveText("494");
    if (result === "now") {
      await expect(page.locator(".frame")).toHaveAttribute(
        "data-reveal",
        "align",
      );
      await expect(page.locator("#suspense")).toBeHidden();
      await expect(
        page.locator(".light-guide[data-tone=rainbow]"),
      ).toBeVisible();
      await expect(card).toBeHidden();
    } else {
      await expect(page.locator(".frame")).toHaveAttribute(
        "data-reveal",
        "freeze",
      );
      await expect(card).toBeHidden();
      await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
    }
    await expect(page.locator("#suspense")).toBeHidden();
    await expect(page.locator(".spinning")).toHaveCount(3);
  }
});

test("最終曲の煽りは二段の記録に重ねず、曲・目盛り・当落を再読込しても維持", async ({
  page,
}, info) => {
  await forceDetails(page, "songDuo", {
    game: "16",
    songGame: "3",
    markFirst0: "1",
    markFirst3: "2",
    mark6: "3",
  });
  await end(page);
  await end(page);
  const text = await question(page);
  await expect(page.locator("#practiceBoard span")).toHaveCount(16);
  await expect(page.locator("#practiceTotal")).toHaveCount(0);
  await expect(page.locator("#suspense")).toHaveText("最後の一音は…!?");
  await page.reload();
  expect(await question(page)).toBe(text);
  await page
    .locator(".lcd")
    .screenshot({ path: info.outputPath("wait-song.png") });
  const card = await page.locator("#suspense").boundingBox();
  const rail = await page.locator("#practiceBoard").boundingBox();
  expect(card && rail && card.y + card.height < rail.y).toBe(true);
  await page.click("#lowerPanel");
  await expect(page.locator("#suspense")).toBeHidden();
  await expect(page.locator("#awardArt")).toContainText("突入！");
  await page.click("#lowerPanel");
  await expect(page.locator(".light-guide[data-tone=cyan]")).toBeVisible();
  await page.reload();
  await expect(page.locator("#suspense")).toBeHidden();
  await expect(page.locator("#awardArt")).toBeHidden();
  await expect(page.locator("#games")).toHaveText("2");
  await expect(page.locator("#coins")).toHaveText("491");
});
