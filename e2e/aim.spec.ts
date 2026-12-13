import { forceNext } from "./debug.ts";
import { test, expect } from "./fixtures.ts";

test("レバーONから狙う図柄だけが光り、停止・再読込で指示が増えない", async ({
  page,
}, info) => {
  await page.goto("/");
  await page.click("#fast");
  await forceNext(page, "cherry");
  await page.click("#start");
  await expect(page.locator("#target")).toHaveAttribute("alt", "BAR");
  await expect(page.locator("#aim")).toBeVisible();
  await expect(page.locator(".aiming")).toHaveCount(1);
  await expect(page.locator(".target-lit img").first()).toHaveAttribute(
    "src",
    /bar.png$/,
  );
  await page.keyboard.press("1");
  await expect(page.locator("#aim")).toBeHidden();
  await page.reload();
  await expect(page.locator("#aim")).toBeHidden();
  await page.keyboard.press("2");
  await page.keyboard.press("3");
  await expect(page.locator("#event")).not.toHaveText("チェリー");
  if (await page.locator(".lcd>video").isVisible())
    await page.click(".lcd>video");
  await forceNext(page, "melon");
  await page.click("#start");
  await expect(page.locator("#target")).toHaveAttribute("alt", "スイカ");
  await expect(page.locator("#aim")).toContainText("右下がり");
  await expect(page.locator(".aiming")).toHaveCount(3);
  await page.screenshot({
    path: "test-results/" + info.project.name + "/aim.png",
  });
  await page.keyboard.press("3");
  await page.reload();
  await expect(page.locator(".aiming")).toHaveCount(2);
  await page.keyboard.press("1");
  await page.keyboard.press("2");
  await expect(page.locator("#aim")).toBeHidden();
  await expect(page.locator("#event")).not.toHaveText("スイカ");
});

test("ボーナスは指示なしで第三停止後に逆回転し、7が自動で光る", async ({
  page,
}) => {
  await page.goto("/");
  await page.click("#fast");
  for (const [flag, color] of [
    ["bonus", "red"],
    ["blue", "blue"],
    ["premium", "red"],
  ]) {
    await forceNext(page, flag);
    await page.click("#start");
    for (const digit of ["3", "2"]) {
      await page.keyboard.press(digit);
      await expect(page.locator("#aim")).toBeHidden();
    }
    await page.keyboard.press("1");
    await expect(page.locator(".frame.reverse.awarded")).toBeVisible();
    await expect(page.locator("main")).toHaveClass(/rainbow/);
    await expect(page.locator(".hit-lit")).toHaveCount(3);
    for (const symbol of await page.locator(".hit-lit img").all()) {
      await expect(symbol).toHaveAttribute(
        "src",
        new RegExp("7-" + color + ".png$"),
      );
    }
    await page.click(".lcd > video");
    if (flag === "blue")
      for (let i = 0; i < 7; i++) await page.keyboard.press("Space");
  }
  await expect(page.locator("#hits")).toHaveText("3");
});
test("CZ突入は単色の逆回転フラッシュ、ATでも虹色を出さない", async ({
  page,
}) => {
  await page.goto("/");
  await page.click("#fast");
  for (const flag of ["cz", "at"]) {
    await forceNext(page, flag);
    await page.click("#start");
    for (const key of "123") await page.keyboard.press(key);
    if (flag === "cz")
      await expect(page.locator(".frame.reverse.flash")).toBeVisible();
    await expect(page.locator("main")).not.toHaveClass(/rainbow/);
    await expect(page.locator(".frame.awarded")).toHaveCount(0);
    await page.click(".lcd > video");
  }
});
