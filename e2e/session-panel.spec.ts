import { test, expect, pullLever } from "./fixtures.ts";
import { initial } from "../src/engine/game.ts";
import { productionSetting } from "../src/engine/rules.ts";
import { productionURL } from "./ports.ts";
import { addSaveInitScript } from "./save-script.ts";
import { forceDetails, openDebug } from "./debug.ts";

test.use({ hasTouch: true });
test("公開版の小画面でSESSION当選からタッチ操作でBARを揃える", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await addSaveInitScript(
    page,
    (s) => {
      window.testSave.setItem(
        "melslot.v3",
        JSON.stringify({ s, sound: false }),
      );
      Math.random = () => 0;
    },
    { ...initial(), setting: productionSetting, mode: "extra", left: 5 },
  );
  await page.goto(productionURL);
  const lamp = page.locator("#sessionLamp");
  await expect(lamp).toHaveAttribute("data-state", "off");
  await pullLever(page);
  for (const i of [2, 0, 1]) await page.locator(".stops button").nth(i).click();
  await expect(lamp).toHaveAttribute("data-state", "on");
  const filter = await lamp.evaluate((el) => getComputedStyle(el).filter);
  const box = (await lamp.boundingBox())!;
  const reels = (await page.locator("#reels").boundingBox())!;
  expect(box.x + box.width).toBeLessThan(reels.x);
  expect(box.y).toBeGreaterThan(reels.y + reels.height / 2);
  await pullLever(page);
  await expect(page.locator(".bar-cut")).toBeVisible();
  await page.locator(".reel").nth(1).tap();
  await page.locator(".stops button").first().tap();
  await page.click("#lowerPanel");
  await expect(page.locator(".frame[data-bar-flash]")).toHaveCount(1);
  await expect(lamp).toHaveAttribute("data-state", "on");
  await expect(lamp).toHaveCSS("filter", filter);
  await expect(page.locator("#awardArt")).toContainText("DUAL DRIVE");
  await expect(lamp).toHaveAttribute("data-state", "off");
  await expect(page.locator(".spinning")).toHaveCount(3);
});
test("4倍速オートでBARを揃えて本回転を精算する", async ({ page }) => {
  await page.goto("/");
  await forceDetails(page, "cz", {
    game: "2",
    result: "now",
    timing: "lever",
    role: "bell",
  });
  await pullLever(page);
  for (const key of "123") await page.keyboard.press(key);
  await openDebug(page, "run");
  await page.selectOption("#autoSpeed", "4");
  await page.selectOption("#autoPause", "never");
  await page.click("#auto");
  await expect(page.locator(".frame[data-bar-flash]")).toHaveCount(1);
  await expect(page.locator("#games")).not.toHaveText("1");
});
