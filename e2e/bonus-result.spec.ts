import type { Page } from "@playwright/test";
import { initial, start, stop } from "../src/engine/game.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import { test, expect } from "./fixtures.ts";

function settle(s: GameState, flag: Flag, rate = 0.99) {
  expect(start(s, flag, () => rate)).toBe(true);
  for (const i of s.spin!.nav ?? [0, 1, 2]) expect(stop(s, i)).toBe(true);
}
async function load(page: Page, state: GameState) {
  await page.goto("/");
  await page.evaluate((s) => {
    localStorage.setItem(
      "melslot.v1",
      JSON.stringify({ s, levels: {}, sound: false }),
    );
  }, state);
  await page.reload();
  await expect(page.locator("#stage")).not.toBeEmpty();
}
async function finish(page: Page, order: number[]) {
  for (const i of order) await page.keyboard.press(String(i + 1));
}
function fits(lcd: HTMLElement) {
  const box = lcd.getBoundingClientRect();
  const names = [
    "#bonusResult > b",
    "#bonusResult > strong",
    "#bonusResult > div",
    "#giftCheck > b",
    "#giftNotes",
    "#giftLine",
  ];
  const visible = names
    .map((id) => lcd.querySelector<HTMLElement>(id)!)
    .filter((el) => el.offsetWidth);
  const bad: string[] = [];
  for (const [i, el] of visible.entries()) {
    const a = el.getBoundingClientRect();
    if (
      a.left < box.left ||
      a.right > box.right ||
      a.top < box.top ||
      a.bottom > box.bottom ||
      el.scrollWidth > el.clientWidth + 1
    )
      bad.push(el.textContent || el.id);
    for (const other of visible.slice(i + 1)) {
      const b = other.getBoundingClientRect();
      if (
        a.left < b.right &&
        a.right > b.left &&
        a.top < b.bottom &&
        a.bottom > b.top
      )
        bad.push(el.textContent + " × " + other.textContent);
    }
  }
  for (const note of lcd.querySelectorAll<HTMLElement>("#giftNotes > span")) {
    if (note.scrollWidth > note.clientWidth + 1)
      bad.push(note.getAttribute("aria-label") || "gift");
  }
  return bad;
}
test("プロローグ終了は消化Gと実払出。第3停止からメニュー・手動BET・復元を越えて保持", async ({
  page,
}, testInfo) => {
  const s = initial();
  s.manualBet = true;
  settle(s, "at");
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
  await expect(result).toBeVisible();
  await expect(result).toContainText("プロローグBONUS");
  await expect(result.locator("[data-paid]")).toHaveText("90");
  await expect(result.locator("[data-games]")).toContainText("7 G");
  await page.click("#menu");
  await page.keyboard.press("1");
  await page.click("#ok");
  await expect(result).toBeVisible();
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "bet",
  );
  await page.click("#lowerPanel");
  await expect(result).toBeVisible();
  await page.reload();
  await expect(result.locator("[data-paid]")).toHaveText("90");
  await page.locator(".lcd").screenshot({
    path: testInfo.outputPath("opening-end.png"),
    animations: "disabled",
  });
  await page.click("#lowerPanel");
  await expect(result).toBeHidden();
  await expect(page.locator(".spinning")).toHaveCount(3);
});

test("ギフトと終了枚数は320pxでも同時に読める。軽量時の結果に動画や拡大なし", async ({
  page,
}, testInfo) => {
  const s = initial();
  s.moviesMode = "off";
  settle(s, "episode", 0.5);
  s.left = 16;
  settle(s, "strong");
  start(s, "bell", () => 0.5);
  await load(page, s);
  await finish(page, s.spin!.nav!);
  await expect(page.locator("#bonusResult")).toContainText("EPISODE");
  await expect(page.locator("#giftNotes > span")).toHaveCount(3);
  await expect(
    page.locator("#bonusResult :is(video,img), .lcd > video:visible"),
  ).toHaveCount(0);
  await expect(page.locator("#bonusResult > strong")).toHaveCSS(
    "animation-name",
    "none",
  );
  for (const [width, height] of [
    [320, 568],
    [430, 932],
  ]) {
    await page.setViewportSize({ width, height });
    await page.locator(".lcd").screenshot({
      path: testInfo.outputPath("gifts-" + width + ".png"),
      animations: "disabled",
    });
    expect(await page.locator(".lcd").evaluate(fits)).toEqual([]);
  }
});

test("ボーナス中の連続当選は前回の結果だけを表示し、次のレバーで初めて再告知", async ({
  page,
}, testInfo) => {
  const s = initial();
  settle(s, "bonus");
  start(s, "blue", () => 0.99);
  await load(page, s);
  await expect(page.locator("#awardArt[data-confirmed]")).toContainText(
    "BIG BONUS",
  );
  await finish(page, [0, 1, 2]);
  const result = page.locator("#bonusResult");
  await expect(result).toBeVisible();
  await expect(result).toContainText("BIG BONUS");
  await expect(result).not.toContainText("BLUE");
  await expect(result).toContainText("まだ続く");
  await expect(
    page.locator("#attack,#suspense,#awardArt").filter({ visible: true }),
  ).toHaveCount(0);
  await expect(result.locator("[data-games]")).toContainText("1 G");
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
  await expect(page.locator("#awardArt[data-confirmed]")).toContainText(
    "BLUE BONUS",
  );
  await expect(page.locator("#attack")).toBeVisible();
  await expect(page.locator(".spinning")).toHaveCount(3);
});
test("ボーナス終了のフィナーレは結果画面の次レバーまで保留し、そこで一度だけ再生", async ({
  page,
}) => {
  const s = initial();
  settle(s, "bonus");
  settle(s, "bell");
  start(s, "finale", () => 0.99);
  await load(page, s);
  await finish(page, [0, 1, 2]);
  await expect(page.locator("#bonusResult")).toBeVisible();
  const film = page.locator(".lcd > video");
  await expect(film).toBeHidden();
  await page.reload();
  await expect(page.locator("#bonusResult")).toBeVisible();
  await page.click("#lowerPanel");
  await expect(film).toHaveAttribute("src", /finale\.mp4$/);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator(".stops button:enabled")).toHaveCount(3);
  await page.click("#lowerPanel");
  await expect(film).toBeHidden();
  await expect(page.locator(".spinning")).toHaveCount(2);
  await page.reload();
  await expect(film).toBeHidden();
  await expect(page.locator(".spinning")).toHaveCount(2);
});

test("ギフト10個とMAXを払い出しやタイトルと重ねず、320pxで同時に表示", async ({
  page,
}, testInfo) => {
  const s = initial();
  s.moviesMode = "major";
  settle(s, "premium");
  for (let i = 0; i < 4; i++) settle(s, "strong", 0.999);
  for (let i = 0; i < 34; i++) settle(s, "bell");
  expect(s.bonusResult).toMatchObject({
    kind: "premium",
    paid: 514,
    games: 38,
  });
  await page.setViewportSize({ width: 320, height: 568 });
  await load(page, s);
  await expect(page.locator("#bonusResult")).toContainText("PREMIUM LIVE");
  await expect(page.locator("#giftNotes > span")).toHaveCount(10);
  await expect(page.locator("#giftNotes > span").last()).toHaveText("MAX");
  await page.locator(".lcd").screenshot({
    path: testInfo.outputPath("ten-gifts.png"),
    animations: "disabled",
  });
  expect(await page.locator(".lcd").evaluate(fits)).toEqual([]);
});
test("ボーナス終了時の貸出は結果を隠さず、復元データの集計区間も正しい", async ({
  page,
}) => {
  const s = initial();
  settle(s, "bonus");
  settle(s, "bell");
  s.left = 1;
  s.coins = 3;
  for (const key of ["bonusProgress", "bonusNotice", "bonusResult"])
    Reflect.deleteProperty(s, key);
  start(s, "bell", () => 0.25);
  await load(page, s);
  await finish(page, s.spin!.nav!.slice().reverse());
  await expect(page.locator("#borrow")).toBeVisible();
  const result = page.locator("#bonusResult");
  await expect(result.locator("[data-paid]")).toHaveText("0");
  await expect(result.locator("[data-games]")).toHaveText("復元後 消化 1 G");
  await page.click("#borrow");
  await expect(page.locator("#coins")).toHaveText("500");
  await expect(result).toBeVisible();
  await page.reload();
  await expect(result.locator("[data-games]")).toHaveText("復元後 消化 1 G");
  await page.click("#lowerPanel");
  await expect(result).toBeHidden();
});
