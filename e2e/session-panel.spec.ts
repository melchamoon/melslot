import { test, expect, pullLever } from "./fixtures.ts";
import { initial } from "../src/engine/game.ts";
import { productionSetting } from "../src/engine/rules.ts";
import { reelWait } from "../src/reel-wait.ts";
import { productionURL } from "./ports.ts";
import { addSaveInitScript } from "./save-script.ts";
import { choose, forceDetails, openDebug } from "./debug.ts";

test.use({ hasTouch: true });
test("公開版の小画面でSESSION当選からセッション柄を自動で揃える", async ({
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
    {
      ...initial(),
      setting: productionSetting,
      mode: "extra",
      left: 5,
      run: { part: 3, clear: false, locked: false, drive: false },
    },
  );
  await page.goto(productionURL);
  const lamp = page.locator("#sessionLamp");
  await expect(lamp).toHaveCount(0);
  await pullLever(page);
  for (const i of [2, 0, 1]) await page.locator(".stops button").nth(i).click();
  await expect(lamp).toHaveCount(0);
  await pullLever(page);
  // The production build keeps its wait. The guide lights up after it.
  await expect(page.locator(".light-guide")).toBeVisible({
    timeout: reelWait + 3000,
  });
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0, {
    timeout: 8000,
  });
  await expect(page.locator("#awardArt")).toContainText("DUAL DRIVE");
  await expect(lamp).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(3);
});
test("4倍速オートでは逆回転を省略して本回転を精算する", async ({ page }) => {
  await page.goto("/");
  await forceDetails(page, "extra", {
    game: "2",
    result: "now",
    role: "bell",
  });
  await pullLever(page);
  for (const key of "123") await page.keyboard.press(key);
  await openDebug(page, "run");
  await choose(page, "autoSpeed", 4);
  await page.selectOption("#autoPause", "never");
  await page.click("#auto");
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
  await expect(page.locator("#games")).not.toHaveText("1");
});
