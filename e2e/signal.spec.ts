import { forceNext } from "./debug.ts";
import { test, expect } from "./fixtures.ts";
test("先バレと一発告知の点灯はリロードで復元し第三停止で消灯する", async ({
  page,
}, info) => {
  await page.goto("/");
  await page.click("#fast");
  for (const [mode, flag, lamp] of [
    ["early", "prelude", "headsUp"],
    ["win", "blue", "victory"],
  ] as const) {
    await page.click("#menu");
    await page.selectOption("#signal", mode);
    await page.selectOption("#moviesMode", "off");
    await page.click("#ok");
    await forceNext(page, flag);
    await page.click("#start");
    const led = page.locator("#signalLamp");
    await expect(led).toHaveAttribute("data-light", lamp);
    await expect(led).toBeVisible();
    await page.keyboard.press("1");
    await page.reload();
    await expect(led).toBeVisible();
    await expect(led).toHaveAttribute("data-light", lamp);
    await page.keyboard.press("2");
    await page.waitForTimeout(360);
    await page.screenshot({
      path: "test-results/" + info.project.name + "/" + mode + ".png",
    });
    await page.keyboard.press("3");
    await expect(led).toBeHidden();
  }
});
test("AT専用の選曲だけを保存し、上位ATの自動選曲に戻せる", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  const stage = page.locator("main");
  await page.goto("/");
  await page.click("#fast");
  await page.click("#menu");
  const options = await page
    .locator("#setlist option")
    .evaluateAll((nodes) => nodes.map((n) => n.getAttribute("value")));
  expect(options).toEqual(["auto", "rush", "upper"]);
  await page.selectOption("#setlist", "rush");
  await page.click("#ok");
  await forceNext(page, "top");
  await page.click("#start");
  for (const n of "123") await page.keyboard.press(n);
  await page.click(".lcd>video");
  await expect(stage).toHaveAttribute("data-zone", "at");
  await expect(stage).toHaveAttribute("data-music", "rush");
  await page.reload();
  await expect(stage).toHaveAttribute("data-music", "rush");
  await page.click("#menu");
  await expect(page.locator("#setlist")).toHaveValue("rush");
  await page.click('[data-jump="soundTitle"]');
  await page.waitForTimeout(370);
  await page.screenshot({
    path: "test-results/" + info.project.name + "/setlist.png",
  });
  await page.selectOption("#setlist", "auto");
  await page.click("#ok");
  await expect(stage).toHaveAttribute("data-music", "upper");
  await expect(stage).toHaveCSS("--beat", "312.5ms");
  await expect(page.locator("#backdrop video")).toHaveCount(0);
  expect(errors).toEqual([]);
});
