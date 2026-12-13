import { forceNext } from "./debug.ts";
import { test, expect } from "./fixtures.ts";

test("小役専用の発光・狙え表示はなく、全役で通常速度を保つ", async ({
  page,
}, info) => {
  await page.addInitScript(() => {
    Math.random = () => 0.95;
  });
  await page.goto("/");
  await page.click("#fast");
  await page.click("#menu");
  await page.selectOption("#moviesMode", "off");
  await page.click("#ok");
  const lcd = page.locator(".lcd");
  for (const role of [
    "miss",
    "cherry",
    "melon",
    "bell",
    "replay",
    "chance",
    "strong",
  ]) {
    await forceNext(page, role);
    await page.click("#start");
    await expect(page.locator("#accent")).toHaveCount(0);
    await expect(lcd).not.toContainText(
      /狙え|チェリー|スイカ|ベル|リプレイ|セッション目|BAR/,
    );
    const strips = page.locator(".spinning .strip");
    expect(
      await strips.evaluateAll((els) =>
        els.map((el) => getComputedStyle(el).animationDuration),
      ),
    ).toEqual(["0.75s", "0.75s", "0.75s"]);
    await expect(page.locator(".reel .cell:not([class=cell])")).toHaveCount(0);
    if (role === "cherry")
      await page.screenshot({
        path: "test-results/" + info.project.name + "/regular-spin.png",
      });
    await page.keyboard.press("3");
    if (role === "melon") {
      await page.reload();
      await expect(page.locator("#accent")).toHaveCount(0);
    }
    await page.keyboard.press("2");
    await expect(page.locator(".reel .hit-lit")).toHaveCount(0);
    await page.keyboard.press("1");
    await expect(page.locator("#accent")).toHaveCount(0);
    await expect(lcd).not.toContainText(
      /狙え|チェリー|スイカ|ベル|リプレイ|セッション目|BAR/,
    );
  }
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
      await expect(page.locator(".lcd")).not.toContainText("狙え");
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
test("中段チェリーを強制し左下段のシャッターと当選時の出目を復元", async ({
  page,
}, info) => {
  await page.addInitScript(() => {
    Math.random = () => 0.8;
  });
  await page.goto("/");
  await page.click("#menu");
  await page.selectOption("#moviesMode", "off");
  await page.click("#ok");
  await forceNext(page, "middleCherry");
  await page.click("#start");
  await page.keyboard.press("1");
  const left = page.locator("#reels .reel").first();
  await expect(left.locator(".cell").nth(1)).toHaveAttribute(
    "data-symbol",
    "2",
  );
  await expect(left.locator(".cell").nth(2)).toHaveClass(/shutter/);
  await page.reload();
  await expect(left.locator(".shutter")).toBeVisible();
  await page.keyboard.press("2");
  await page.keyboard.press("3");
  await expect(page.locator("#at")).toHaveText("1");
  await expect(page.locator("#pay")).toHaveText("2");
  await expect(page.locator(".rewinding")).toHaveCount(0);
  await expect(page.locator(".lcd")).not.toContainText(/チェリー|セッション目/);
  await expect(left.locator('[data-symbol="4"]')).toHaveCount(0);
  await page.screenshot({
    path: "test-results/" + info.project.name + "/jackpot-cherry.png",
  });
});
