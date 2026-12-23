import { aimReel } from "./aim-reel.ts";
import { finishDriveJudge, flyDrive } from "../test/support.ts";
import type { Page } from "@playwright/test";
import { initial, start, stop } from "../src/engine/game.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import { enterBonus, payingBonus } from "./bonus-entry.ts";
import { test, expect } from "./fixtures.ts";
import { spinAfterReveal } from "./award-controls.ts";

function settle(s: GameState, flag: Flag, rate = 0.99) {
  expect(start(s, flag, () => rate)).toBe(true);
  for (const i of s.spin!.nav ?? [0, 1, 2]) expect(stop(s, i)).toBe(true);
}
async function load(page: Page, state: GameState) {
  await page.goto("/");
  await page.evaluate((s) => {
    window.testSave.setItem(
      "melslot.v3",
      JSON.stringify({ s, levels: {}, sound: false }),
    );
  }, state);
  await page.reload();
  await expect(page.locator("#stage")).not.toBeEmpty();
}
async function finish(page: Page, order: number[]) {
  for (const i of order) await aimReel(page, i);
}
function fits(lcd: HTMLElement) {
  const box = lcd.getBoundingClientRect();
  const payout = lcd.querySelector<HTMLElement>("#bonusResult > strong")!;
  const a = payout.getBoundingClientRect();
  return (
    a.left >= box.left &&
    a.right <= box.right &&
    a.top >= box.top &&
    a.bottom <= box.bottom &&
    payout.scrollWidth <= payout.clientWidth + 1
  );
}
function background(page: Page, art: string) {
  return expect(page.locator("#bonusResult")).toHaveCSS(
    "background-image",
    new RegExp("bonus-result-" + art + "\\.jpg"),
  );
}

test("プロローグ終了はTOTALのみ。手動MAX BETで表示し再読み込み後も保持", async ({
  page,
}, testInfo) => {
  const s = initial();
  settle(s, "at");
  // The announcement pays its common bell without spending the bonus.
  settle(s, "common");
  start(s, "bell", () => 0.3);
  for (const n of s.spin!.nav!.slice().reverse()) stop(s, n);
  for (let i = 0; i < 5; i++) settle(s, "bell");
  start(s, "bell", () => 0.3);
  const order = s.spin!.nav!;
  await load(page, s);
  const result = page.locator("#bonusResult");
  await finish(page, order.slice(0, 2));
  await expect(result).toBeHidden();
  await page.reload();
  await finish(page, order.slice(2));
  await expect(result).toBeHidden();
  await page.click("#menu");
  await page.keyboard.press("1");
  await page.click("#ok");
  await expect(result).toBeHidden();
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "bet",
  );
  await page.keyboard.press("b");
  await expect(result).toBeVisible();
  await page.reload();
  await expect(result.locator("strong")).toHaveAttribute(
    "aria-label",
    "TOTAL 106枚",
  );
  await expect(result).toHaveText("TOTAL106枚");
  await background(page, "opening");
  await page.locator(".lcd").screenshot({
    path: testInfo.outputPath("opening-end.png"),
    animations: "disabled",
  });
  await page.click("#lowerPanel");
  await expect(result).toBeHidden();
  await expect(page.locator(".spinning")).toHaveCount(3);
});

test("シングルの終了画面はドラムRUSHの絵とTOTALのみ", async ({
  page,
}, testInfo) => {
  const s = initial();
  enterBonus(s, "bonus");
  s.left = 15;
  settle(s, "strong");
  start(s, "bell", () => 0.5);
  await load(page, s);
  await finish(page, s.spin!.nav!);
  await page.click("#lowerPanel");
  await expect(page.locator("#bonusResult")).toHaveText(/^\s*TOTAL[0-9,]+枚$/);
  await background(page, "drum");
  await expect(page.locator("#gifts")).toBeHidden();
  await expect(
    page.locator("#bonusResult :is(video,img), .lcd > video:visible"),
  ).toHaveCount(0);
  for (const [width, height] of [
    [320, 568],
    [430, 932],
  ]) {
    await page.setViewportSize({ width, height });
    await page.locator(".lcd").screenshot({
      path: testInfo.outputPath("single-drum-" + width + ".png"),
      animations: "disabled",
    });
    expect(await page.locator(".lcd").evaluate(fits)).toBe(true);
  }
});

for (const [kind, art] of [
  ["bonus", "guitar"],
  ["double", "double"],
] as const) {
  test(
    "ギターRUSHの終了画面は対応する一枚絵とTOTALのみ " + kind,
    async ({ page }) => {
      const s = initial();
      enterBonus(s, kind);
      s.track = "guitar";
      s.left = 1;
      settle(s, "bell");
      expect(s.bonusResult?.kind).toBe(kind);
      await load(page, s);
      await page.keyboard.press("b");
      await expect(page.locator("#bonusResult")).toHaveText("TOTAL15枚");
      await background(page, art);
      const loaded = await page.evaluate(
        async (file) => {
          const image = new Image();
          image.src = file;
          await image.decode();
          return image.naturalWidth > 0;
        },
        "./assets/bonus-result-" + art + ".jpg",
      );
      expect(loaded).toBe(true);
    },
  );
}

test("ボーナス中の連続当選は前回の結果だけを表示し、次のレバーで初めて再告知", async ({
  page,
}, testInfo) => {
  const s = initial();
  enterBonus(s, "bonus");
  // The deciding lever's next game starts the payout. Win on the one after.
  settle(s, "bell");
  expect(start(s, "judge", () => 0.99)).toBe(true);
  await load(page, s);
  await finish(page, [0, 1, 2]);
  await page.click("#lowerPanel");
  const result = page.locator("#bonusResult");
  await expect(result).toBeVisible();
  await expect(result).toHaveText(/^\s*TOTAL[0-9,]+枚$/);
  await background(page, "drum");
  await expect(
    page.locator("#suspense,#awardArt").filter({ visible: true }),
  ).toHaveCount(0);
  await page.reload();
  await expect(result).toBeVisible();
  await page.locator(".lcd").screenshot({
    path: testInfo.outputPath("next-award.png"),
    animations: "disabled",
  });
  await page.click("#lowerPanel");
  await expect(result).toBeHidden();
  await expect(page.locator(".frame[data-reveal]")).toBeVisible();
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "wait",
  );
  // The heading is written when the reveal releases the reels.
  await spinAfterReveal(page);
  await expect(
    page.locator("#awardArt[data-confirmed][data-kind=judge]"),
  ).toContainText("ボーナス確定");
});
test("ボーナス終了のフィナーレは結果画面の次レバーまで保留し、そこで一度だけ再生", async ({
  page,
}) => {
  const s = initial();
  enterBonus(s, "bonus");
  settle(s, "bell");
  start(s, "finale", () => 0.99);
  await load(page, s);
  const stage = page.locator("#backdrop .stageFilm");
  await expect(stage).toHaveJSProperty("paused", false);
  await finish(page, [0, 1, 2]);
  await expect(stage).toHaveJSProperty("paused", false);
  await page.click("#lowerPanel");
  await expect(page.locator("#bonusResult")).toBeVisible();
  await expect(stage).toHaveCount(0);
  const film = page.locator(".lcd > video");
  await expect(film).toBeHidden();
  await page.reload();
  await expect(page.locator("#bonusResult")).toBeVisible();
  await expect(page.locator("#bonusResult")).toHaveText(/^\s*TOTAL[0-9,]+枚$/);
  await page.click("#lowerPanel");
  await expect(film).toHaveAttribute("src", /finale\.mp4$/);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator(".stops button:enabled")).toHaveCount(3);
  await page.click("#lowerPanel");
  await expect(film).toBeVisible();
  await expect(page.locator(".spinning")).toHaveCount(2);
  await page.reload();
  await expect(film).toBeHidden();
  await expect(page.locator(".spinning")).toHaveCount(2);
});

test("SKY BONUSはギフトが満タンでも320pxで青空の絵とTOTALのみ表示", async ({
  page,
}, testInfo) => {
  const s = initial();
  payingBonus(s, "blue");
  for (let i = 0; i < 4; i++) settle(s, "strong", 0.999);
  while (!s.bonusResult) settle(s, "bell");
  expect(s.bonusResult).toMatchObject({ kind: "blue", clip: "blue" });
  await page.setViewportSize({ width: 320, height: 568 });
  await load(page, s);
  await page.click("#lowerPanel");
  await expect(page.locator("#bonusResult")).toHaveText(
    "TOTAL" + s.bonusResult.paid + "枚",
  );
  await background(page, "sky");
  await expect(page.locator("#gifts")).toBeHidden();
  await page.locator(".lcd").screenshot({
    path: testInfo.outputPath("sky-end.png"),
    animations: "disabled",
  });
  expect(await page.locator(".lcd").evaluate(fits)).toBe(true);
});
test("DUAL BONUSの最終リザルトは専用背景の下部に実払い出しのTOTALを表示", async ({
  page,
}, testInfo) => {
  const s = initial();
  settle(s, "legend");
  settle(s, "miss");
  finishDriveJudge(s);
  flyDrive(s, 0.4);
  const target = s.left;
  // The bells of the flight are paid out as well.
  const flown = s.bonusProgress!.paid;
  expect(s).toMatchObject({ mode: "bonus", bonusType: "legend" });
  while (s.left > 15) settle(s, "bell", 0.98);
  expect(start(s, "bell", () => 0.98)).toBe(true);
  await page.setViewportSize({ width: 320, height: 568 });
  await load(page, s);
  const result = page.locator("#bonusResult");
  await finish(page, s.spin!.nav!);
  await expect(result).toBeHidden();
  await page.keyboard.press("b");
  await background(page, "dual");
  expect(
    await page.evaluate(async () => {
      const image = new Image();
      image.src = "./assets/bonus-result-dual.jpg";
      await image.decode();
      return [image.naturalWidth, image.naturalHeight];
    }),
  ).toEqual([1344, 756]);
  const paid = flown + Math.ceil(target / 15) * 15;
  await expect(result).toHaveText(`TOTAL${paid}枚`);
  await expect(result).toHaveCSS("align-content", "end");
  await expect(result.locator("i")).toBeHidden();
  const lcd = page.locator(".lcd");
  expect(await lcd.evaluate(fits)).toBe(true);
  await lcd.screenshot({
    path: testInfo.outputPath("dual-end.png"),
    animations: "disabled",
  });
  await page.reload();
  await expect(result).toHaveText(`TOTAL${paid}枚`);
  await page.keyboard.press("Space");
  await expect(result).toBeHidden();
});

test("ボーナス終了時に貸出を挟み、MAX BET後は再読込しても同じ集計を表示する", async ({
  page,
}) => {
  const s = initial();
  enterBonus(s, "bonus");
  settle(s, "bell");
  s.left = 1;
  s.coins = 3;
  start(s, "bell", () => 0.25);
  await load(page, s);
  await finish(page, s.spin!.nav!.slice().reverse());
  await expect(page.locator("#borrow")).toBeVisible();
  const result = page.locator("#bonusResult");
  await expect(result).toBeHidden();
  await page.click("#borrow");
  await expect(page.locator("#coins")).toHaveText("501");
  await page.click("#lowerPanel");
  await expect(result).toBeVisible();
  await page.reload();
  await expect(result).toHaveText("TOTAL16枚");
  await page.click("#lowerPanel");
  await expect(result).toBeHidden();
});
