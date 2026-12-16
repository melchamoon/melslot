import { forceNext } from "./debug.ts";
import { test, expect, createSave } from "./fixtures.ts";
test("超セッション最終Gの第3停止からMAX BET・再読込まで当落を保留し、レバーで初めて失敗を表示", async ({
  page,
}, testInfo) => {
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.goto("/");

  await page.click("#menu");
  await page.click("#ok");
  await forceNext(page, "high");
  const spin = async () => {
    await page.keyboard.press("Space");
    await expect(page.locator(".spinning")).toHaveCount(3, { timeout: 10000 });
    for (let i = 0; i < 3; i++) await page.keyboard.press("Space");
  };
  await spin();
  await expect(page.locator("#suspense")).toBeVisible();
  await expect(page.locator("#phrase")).toHaveCount(0);
  for (let i = 0; i < 7; i++) await spin();
  await expect(page.locator("#stage")).toHaveText("超セッション");
  await expect(page.locator("#count")).toHaveText("残り 1 G");
  await expect(page.locator("#phrase")).toHaveCount(0);
  await page.reload();
  await page.keyboard.press("Space");
  await page.screenshot({
    animations: "disabled",
    path: "test-results/" + testInfo.project.name + "/last-turn.png",
  });
  for (let i = 0; i < 3; i++) await page.keyboard.press("Space");
  const concealed = async () => {
    await expect(page.locator("#suspense")).toBeVisible();
    await expect(
      page.locator("#recap,#failure,#awardArt").filter({ visible: true }),
    ).toHaveCount(0);
    await expect(page.locator("#event")).toBeEmpty();
    await expect(page.locator(".lcd")).not.toContainText("セッション失敗");
  };
  await concealed();
  const read = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("melslot.v2")!).s);
  expect(await read()).toMatchObject({
    games: 9,
    at: 0,
    mode: "normal",
    retry: true,
    spin: null,
    verdict: { won: false, kind: "high" },
  });
  await expect(page.locator("#judge, #lanes, .lcd .combo")).toHaveCount(0);
  await page.screenshot({
    animations: "disabled",
    path: "test-results/" + testInfo.project.name + "/concealed.png",
  });
  await page.click("#menu");
  await page.click("#ok");
  await page.keyboard.press("b");
  expect((await read()).bet).toBe(true);
  await concealed();
  await page.reload();
  await concealed();
  await page.keyboard.press("Space");
  await expect(page.locator("#recap")).toBeHidden();
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator("#failure b")).toHaveText("超セッション失敗");
  await expect(page.locator("#failure strong")).toHaveCount(0);
  await expect(page.locator("#failure small")).toHaveText(
    "あと少し。次こそ決めよう！",
  );
  await expect(page.locator("#failure")).not.toContainText("RETRY");
  await page.screenshot({
    animations: "disabled",
    path: "test-results/" + testInfo.project.name + "/failure.png",
  });
  expect(await read()).toMatchObject({
    games: 9,
    at: 0,
    mode: "normal",
    retry: false,
    spin: { stopped: [], verdict: { won: false, kind: "high" } },
  });
  await page.reload();
  await expect(page.locator("#failure b")).toHaveText("超セッション失敗");
  await page.click(".stops button:last-child");
  const failure = page.locator("#failure");
  await expect(failure).toBeVisible();
  await expect(page.locator(".spinning")).toHaveCount(2);
  for (const key of "21") await page.keyboard.press(key);
  const settled = await read();
  expect(settled).toMatchObject({
    games: 10,
    spin: null,
    resultNotice: { won: false, kind: "high" },
  });
  await page.click("#menu");
  await page.click("#ok");
  await expect(failure).toBeVisible();
  await page.keyboard.press("b");
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "start",
  );
  await page.reload();
  await expect(failure).toBeVisible();
  await expect(failure.locator("b")).toHaveText("超セッション失敗");
  const bet = await read();
  expect(bet.bet).toBe(true);
  expect(bet.coins).toBe(settled.coins - 3);
  await page.keyboard.press("Space");
  await expect(failure).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(3);
  expect(await read()).toMatchObject({
    games: 10,
    coins: bet.coins,
    resultNotice: null,
  });
  await page.keyboard.press("1");
  await expect(page.locator(".spinning")).toHaveCount(2);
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
        const data = JSON.parse(localStorage.getItem("melslot.v2")!);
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
        localStorage.setItem("melslot.v2", JSON.stringify(data));
      },
      [tier, top, combo] as const,
    );
    await page.reload();
    await page.keyboard.press("Space");
    await expect(page.locator(".spinning")).toHaveCount(3, { timeout: 10000 });
    for (let i = 0; i < 3; i++) await page.keyboard.press("Space");
    await page.keyboard.press("b");
    await expect(page.locator("#recap")).toHaveAttribute(
      "data-tier",
      String(tier),
    );
    const amount = page.locator("#tourValue");
    const payout = await amount.textContent();
    expect(payout).toMatch(/^[\d,]+ 枚$/);
    await page.reload();
    await expect(amount).toHaveText(payout!);
    await page.screenshot({
      animations: "disabled",
      path: "test-results/" + testInfo.project.name + "/recap" + tier + ".png",
    });
  }
  await page.click("#data");
  await page.getByText(/ライブリザルト/).click();
  await expect(page.locator(".run")).toHaveCount(3);
  await expect(page.locator(".run").first()).toContainText("8連");
  await expect(page.locator(".run").first()).toContainText("100 G");
  await expect(page.locator(".run").first()).toContainText("差枚");
});
