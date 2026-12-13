import { finishReveal } from "./award-controls.ts";
import type { Page } from "@playwright/test";
import type { GameState } from "../src/engine/types.ts";
import { forceNext, toggleAuto } from "./debug.ts";
import { test, expect } from "./fixtures.ts";

test.beforeEach(async ({ page }) => {
  const epoch = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: epoch });
  await page.clock.pauseAt(epoch + 60_000);
});

async function read(page: Page): Promise<GameState> {
  return page.evaluate(() => JSON.parse(localStorage.getItem("melslot.v1")!).s);
}
async function settle(page: Page, flag: string) {
  await page.addInitScript(() => {
    Math.random = () => 0.95;
  });
  await page.goto("/");
  await forceNext(page, flag);
  await page.click("#lowerPanel");
  for (const key of "123") await page.keyboard.press(key);
  await expect(page.locator("#suspense")).toBeVisible();
  await expect(page.locator("#attack")).toBeHidden();
  await expect(page.locator("#hits")).toHaveText("0");
  await expect(page.locator(".hit-lit, .light-guide")).toHaveCount(0);
  await forceNext(page, "bell");
}
async function begin(page: Page) {
  await page.click("#lowerPanel");
  await expect(page.locator(".frame[data-reveal]")).toBeVisible();
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "wait",
  );
  await finishReveal(page, "paused");
  await expect(page.locator("#attack")).toBeVisible();
  await expect(page.locator(".spinning")).toHaveCount(3);
}

test("青7の7音は本回転中に押し分けられ、途中の再読込で未消化分と当選を復元", async ({
  page,
}, testInfo) => {
  await settle(page, "blue");
  await page.reload();
  await expect(page.locator("#attack")).toBeHidden();
  await begin(page);
  const first = await read(page);
  await page.click("#lowerPanel");
  await page.click("#attack");
  await page.keyboard.press("Space");
  await page.reload();
  await expect(page.locator("#chords .lit")).toHaveCount(3);
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
  expect((await read(page)).attack?.notes).toEqual(first.attack!.notes);
  await page.screenshot({ path: testInfo.outputPath("picking.png") });
  await page.click("#lever");
  for (let n = 0; n < 3; n++) await page.click("#attack");
  const after = await read(page);
  expect(after.games).toBe(1);
  expect(after.coins).toBe(494);
  expect(after.hits).toBe(1);
  expect(after.spin).toEqual(first.spin);
  expect(after.attack).toBeNull();
  expect(after.left).toBe(first.attack!.notes.reduce((a, b) => a + b, 0));
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "stop",
  );
  for (const n of first.spin!.nav!) await page.keyboard.press(String(n + 1));
  expect(await read(page)).toMatchObject({
    games: 2,
    totalIn: 6,
    pay: 15,
    hits: 1,
    coins: 509,
  });
});
test("残りのPUSHは停止ボタン・リール・数字キーで一括受取し、次の当選役を保つ", async ({
  page,
}) => {
  for (const input of ["button", "reel", "key"]) {
    await page.goto("/");
    await page.evaluate(() => localStorage.clear());
    await settle(page, "blue");
    await begin(page);
    await page.click("#attack");
    const s = await read(page);
    const i = s.spin!.nav![0];
    if (input === "key") await page.keyboard.press(String(i + 1));
    else
      await page
        .locator(input === "button" ? ".stops button" : ".reel")
        .nth(i)
        .click();
    const t = await read(page);
    expect(t.attack).toBeNull();
    const centers = s.spin!.centers.slice();
    centers[i] = t.centers[i];
    expect(t.spin).toEqual({ ...s.spin, centers, stopped: [i] });
    expect(t.left).toBe(s.left);
    await page.reload();
    await expect(page.locator("#attack")).toBeHidden();
    expect(await read(page)).toEqual(t);
    for (const n of t.spin!.nav!.slice(1))
      await page.keyboard.press(String(n + 1));
    expect(await read(page)).toMatchObject({
      games: 2,
      hits: 1,
      pay: 15,
      coins: 509,
    });
  }
});

test("W BONUSは虹色の花の後に成功絵とPUSHを表示し、オートで払い出しまで進む", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await settle(page, "double");
  await toggleAuto(page);
  await page.clock.fastForward(1000);
  await expect(page.locator("#attack")).toBeHidden();
  await page.clock.fastForward(2000);
  await expect(page.locator(".frame")).toHaveAttribute("data-glow", "rainbow");
  await expect(page.locator(".hit-lit")).toHaveCount(3);
  await expect(page.locator("#attack")).toBeHidden();
  const locked = await read(page);
  await page.clock.runFor(1000);
  await expect(page.locator(".light-guide")).toHaveCount(0);
  await page.clock.runFor(1629);
  await expect(page.locator("#attack")).toBeHidden();
  await expect(page.locator(".spinning")).toHaveCount(0);
  expect(await read(page)).toEqual(locked);
  await page.clock.runFor(1);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator('#awardArt img[src$="7-red.png"]')).toHaveCount(2);
  await expect(page.locator("#attack")).toBeVisible();
  await page.screenshot({ path: info.outputPath("double.png") });
  await page.clock.fastForward(300);
  await expect(page.locator("#attack")).toBeHidden();
  expect((await read(page)).spin?.stopped).toEqual([]);
  for (let n = 0; n < 3; n++) await page.clock.fastForward(300);
  await expect(page.locator("#games")).toHaveText("2");
  await expect(page.locator("#awardArt[data-confirmed]")).toBeVisible();
  expect(await read(page)).toMatchObject({
    bonusNotice: { won: true, kind: "double" },
    totalIn: 6,
    pay: 15,
    hits: 1,
    coins: 509,
  });
});
