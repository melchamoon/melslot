import { finishReveal, showAward } from "./award-controls.ts";
import { judgeLanding } from "./reveal-times.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import { forceDetails, forceNext } from "./debug.ts";
import { enterBonus } from "./bonus-entry.ts";
import { test, expect } from "./fixtures.ts";
test("初回STのストーリー中に残りG数と昇格をリロード後も維持", async ({
  page,
}, testInfo) => {
  const epoch = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: epoch });
  await page.clock.pauseAt(epoch + 60_000);
  await page.goto("/");

  const step = async (flag: string) => {
    await forceNext(page, flag);
    await page.click("#lowerPanel");
    await expect(page.locator(".spinning")).toHaveCount(3);
    for (const key of ["1", "2", "3"]) await page.keyboard.press(key);
  };
  await forceDetails(page, "hold", {
    phase: "intro",
    story: "answer",
    hold: "judge",
    kind: "double",
    holdTotal: "2",
  });
  await page.click("#lowerPanel");
  for (const key of "123") await page.keyboard.press(key);
  await forceNext(page, "strong");
  await page.click("#lowerPanel");
  await expect(page.locator(".frame[data-chance]")).toHaveAttribute(
    "data-reveal",
    "align",
  );
  await expect(page.locator(".light-guide[data-tone=silver]")).toBeVisible();
  await finishReveal(page, "paused");
  await expect(page.locator("#stStory")).toHaveAttribute("data-step", "1");
  await expect(page.locator("#hold")).toHaveCount(0);
  await expect(page.locator('#skills [data-level="2"]')).toHaveCount(1);
  await expect(page.locator("#count")).toHaveText("残り 20 G");
  await page.screenshot({
    path: "test-results/" + testInfo.project.name + "/hold.png",
  });
  for (const key of "123") await page.keyboard.press(key);
  await page.reload();
  await expect(page.locator("#count")).toHaveText("残り 20 G");
  const held = await page.evaluate(
    () => JSON.parse(localStorage.getItem("melslot.v2")!).s.hold,
  );
  expect(held).toMatchObject({
    left: 1,
    total: 2,
    story: "answer",
    right: { floor: "double" },
  });
  await expect(page.locator("#stStory")).toHaveAttribute(
    "data-story",
    "answer",
  );
  await page.screenshot({
    path: "test-results/" + testInfo.project.name + "/hold-up.png",
  });
  await step("miss");
  await showAward(page);
  const card = page.locator("#awardArt[data-confirmed][data-kind=judge]");
  await expect(card).toBeVisible();
  await expect(card.locator(":scope > div")).toHaveText("ボーナス確定");
  await expect(card.locator(":scope > div > b")).toBeHidden();
  await expect(page.locator("#stStory .st-win")).toBeVisible();
  await page.click("#lowerPanel");
  await finishReveal(page, "paused");
  await expect(page.locator("#stage")).toHaveText("ボーナス");
  await expect(page.locator("#judgeView")).toBeHidden();
  for (const key of "123") await page.keyboard.press(key);
  await step("miss");
  await expect(page.locator("#judgeView")).toHaveAttribute(
    "data-step",
    "ready",
  );
  await expect(page.locator("#awardArt")).toBeHidden();
  await expect(page.locator("#judgeView .judge-title")).toHaveText(
    "LIVE JUDGE",
  );
  await page.click("#lowerPanel");
  await expect(page.locator("#judgeView")).toHaveAttribute(
    "data-step",
    "align",
  );
  await page.clock.runFor(judgeLanding.double);
  await expect(
    page.locator("#judgeView[data-step=seven] .judge-title"),
  ).toHaveText("W BONUS");
  await expect(page.locator("#hold")).toHaveCount(0);
});

test("開封済みギフトは途中のセーブから復元し、特典はボーナス終了時に反映", async ({
  page,
}) => {
  const s = initial();
  enterBonus(s, "bonus");
  s.left = 16;
  start(s, "strong", () => 0.999);
  for (const i of [0, 1, 2]) stop(s, i);
  start(s, "bell", () => 0.5);
  const order = s.spin!.nav!;
  await page.goto("/");
  await page.evaluate((state) => {
    localStorage.setItem(
      "melslot.v2",
      JSON.stringify({ s: state, levels: {}, sound: false }),
    );
  }, s);
  await page.reload();
  await expect(page.locator("#accel")).toHaveText("加速");
  await expect(
    page.locator('#gifts [data-tone="white"]:not([hidden])'),
  ).toHaveCount(2);
  await expect(
    page.locator('#gifts [data-tone="red"]:not([hidden])'),
  ).toHaveCount(1);
  await expect(
    page.locator('#gifts [data-outcome="miss"]:visible'),
  ).toHaveCount(2);
  await expect(page.locator('#gifts [data-outcome="hit"]:visible')).toHaveCount(
    1,
  );
  for (const i of order.slice(0, 2)) await page.keyboard.press(String(i + 1));
  await expect(page.locator("#gifts [data-arrived]")).toHaveCount(0);
  await page.reload();
  await page.keyboard.press(String(order[2] + 1));
  await expect(page.locator("#gifts")).toBeHidden();
  await page.keyboard.press("b");
  await expect(page.locator("#bonusResult")).toHaveText(/^\s*TOTAL[0-9,]+枚$/);
  await expect(page.locator("#count")).toHaveText("残り 0 枚");
  await page.reload();
  await expect(page.locator("#gifts")).toBeHidden();
  await page.click("#lowerPanel");
  await expect(page.locator("#gifts")).toBeHidden();
  await expect(page.locator('#skills [data-level="1"]')).toHaveCount(1);
  // LIVE JUDGE returns to the main set one game short (resume = left - 1).
  await expect(page.locator("#count")).toHaveText("残り 49 G");
});
