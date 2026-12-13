import { forceNext } from "./debug.ts";
import { test, expect, createSave } from "./fixtures.ts";
test("8小節の進行と最終音、不成功画面を次のレバーで抜ける", async ({
  page,
}, testInfo) => {
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.goto("/");

  await page.click("#menu");
  await page.selectOption("#moviesMode", "off");
  await page.click("#ok");
  await forceNext(page, "high");
  const spin = async () => {
    for (let i = 0; i < 4; i++) await page.keyboard.press("Space");
  };
  await spin();
  await expect(page.locator("#phrase i")).toHaveCount(8);
  for (let i = 0; i < 7; i++) await spin();
  await expect(page.locator("#phrase .past")).toHaveCount(7);
  await page.reload();
  await page.keyboard.press("Space");
  await page.screenshot({
    animations: "disabled",
    path: "test-results/" + testInfo.project.name + "/phrase.png",
  });
  for (let i = 0; i < 3; i++) await page.keyboard.press("Space");
  await expect(page.locator("#recap")).toContainText("RETRY");
  const read = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("melslot.v1")!).s);
  expect(await read()).toMatchObject({
    games: 9,
    at: 0,
    mode: "normal",
    retry: true,
    spin: null,
    pendingReveal: null,
  });
  await expect(page.locator("#judge, #lanes, .lcd .combo")).toHaveCount(0);
  await page.screenshot({
    animations: "disabled",
    path: "test-results/" + testInfo.project.name + "/retry.png",
  });
  await page.keyboard.press("Space");
  await expect(page.locator("#recap")).toBeHidden();
  await expect(page.locator(".spinning")).toHaveCount(3);
  expect(await read()).toMatchObject({
    games: 9,
    at: 0,
    mode: "normal",
    retry: false,
    spin: { stopped: [] },
  });
});
test("ライブリザルトの表示と復元、履歴", async ({ page }, testInfo) => {
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.goto("/");
  await createSave(page);
  for (const [tier, top, combo] of [
    [0, false, 0],
    [1, false, 3],
    [2, true, 8],
  ] as const) {
    await page.evaluate(
      ([i, upper, chain]) => {
        const data = JSON.parse(localStorage.getItem("melslot.v1")!);
        const games = (i + 1) * 500;
        Object.assign(data.s, {
          mode: "rush",
          phase: "st",
          games,
          upper,
          at: i + 1,
          chain,
          left: 1,
          earned: i ? 1450 + i * 123 : 105,
          totalIn: games * 3,
          live: {
            game: games - 99,
            spent: games * 3 - 270,
            best: 120,
            perfect: 6,
            great: 0,
            good: 0,
            longest: 6,
            combo: 0,
          },
        });
        localStorage.setItem("melslot.v1", JSON.stringify(data));
      },
      [tier, top, combo] as const,
    );
    await page.reload();
    for (let i = 0; i < 4; i++) await page.keyboard.press("Space");
    await expect(page.locator("#recap")).toHaveAttribute(
      "data-tier",
      String(tier),
    );
    await expect(page.locator("#tourChain")).toHaveText(
      "100 G　" + (combo ? combo + " 連" : "初回のみ"),
    );
    await page.reload();
    await expect(page.locator("#tourDiff")).toContainText("差枚");
    await expect(page.locator("#tourLine")).not.toContainText("COMBO");
    await page.screenshot({
      animations: "disabled",
      path: "test-results/" + testInfo.project.name + "/recap" + tier + ".png",
    });
  }
  await page.click("#data");
  await page.getByText(/ライブリザルト/).click();
  await expect(page.locator(".run")).toHaveCount(3);
});
