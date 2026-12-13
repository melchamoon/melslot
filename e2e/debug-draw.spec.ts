import type { Page } from "@playwright/test";
import type { Snapshot } from "../src/engine/types.ts";
import { forceDetails, forceNext, openDebug, selectFlag } from "./debug.ts";
import { test, expect } from "./fixtures.ts";
async function read(page: Page) {
  return page.evaluate((): Snapshot =>
    JSON.parse(localStorage.getItem("melslot.v1")!),
  );
}
async function play(page: Page) {
  await page.click("#lowerPanel");
  for (const key of ["1", "2", "3"]) await page.keyboard.press(key);
}
test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.click("#menu");
  await page.selectOption("#moviesMode", "off");
  await page.click("#ok");
});
test("候補変更だけでは予約せず、解除・復元・1Gだけの中段チェリー予約に対応", async ({
  page,
}) => {
  await forceNext(page, "bell");
  await selectFlag(page, "middleCherry");
  await expect(page.locator("#debugQueue")).toHaveText("通常ベル");
  await expect(page.locator("#useDetails")).toBeHidden();
  await page.click("#cancelFlag");
  await expect(page.locator("#queued")).toBeEmpty();
  await forceNext(page, "middleCherry");
  await page.reload();
  await expect(page.locator("#queued")).toContainText("中段チェリー");
  await play(page);
  expect((await read(page)).s).toMatchObject({
    forced: 1,
    lastRole: "middleCherry",
    pay: 2,
  });
  expect((await read(page)).debug?.force).toBe("");
});
test("後半の練習回数・目盛りを指定し、予約前と回転途中の保存を分離する", async ({
  page,
}, info) => {
  await forceDetails(page, "retry16", {
    game: "12",
    track: "guitar",
    prize: "high",
    hint: "3",
    mark0: "1",
    mark1: "2",
    mark2: "3",
  });
  await page.reload();
  await openDebug(page, "draw");
  await expect(page.locator("#force")).toHaveValue("retry16");
  await expect(page.locator("#drawSummary")).toContainText("12 G");
  await expect(page.locator("#draw-mark2")).toHaveValue("3");
  await page.locator("#draw-mark2").scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("practice-options.png") });
  await page.keyboard.press("Escape");
  await page.click("#lowerPanel");
  await page.keyboard.press("3");
  await forceDetails(page, "boost", { boost: "18" });
  await page.reload();
  await page.keyboard.press("1");
  await page.keyboard.press("2");
  const after = await read(page);
  expect(after.s.cue).toMatchObject({
    left: 5,
    prize: "high",
    course: {
      target: 16,
      marks: [1, 2, 3],
      continued: "retry",
      fixedTrack: "guitar",
      nextHint: 3,
    },
  });
  expect(after.debug?.force).toEqual("boost");
  await play(page);
  expect((await read(page)).s.boost).toBe(18);
});
test("CZの5G目から指定した役・ロック・色・担当で開始し途中停止を復元", async ({
  page,
}) => {
  await forceDetails(page, "high", {
    game: "5",
    role: "melon",
    result: "now",
    lock: "3",
    color: "red",
    actor: "N",
  });
  await page.click("#lowerPanel");
  await page.keyboard.press("2");
  await page.reload();
  expect((await read(page)).s).toMatchObject({
    mode: "cz",
    left: 4,
    high: true,
    spin: {
      role: "melon",
      lock: 3,
      stopped: [1],
      session: { actor: "N", first: "red", reveal: "now" },
    },
  });
});
test("上位ATの途中開始と、次のボーナス詳細を同時に記憶できる", async ({
  page,
}) => {
  await forceDetails(page, "top", {
    phase: "st",
    left: "6",
    track: "guitar",
    points: "940",
    skill3: "2",
  });
  await page.click("#lowerPanel");
  await page.keyboard.press("1");
  await forceDetails(page, "blue", {
    fixed: "fixed",
    left: "91",
    accel: "2",
    accelLeft: "3",
  });
  await page.reload();
  for (const k of ["2", "3"]) await page.keyboard.press(k);
  expect((await read(page)).s).toMatchObject({
    mode: "rush",
    phase: "st",
    left: 6,
    track: "guitar",
    points: 940,
    skills: [0, 0, 0, 2],
  });
  await play(page);
  expect((await read(page)).s).toMatchObject({
    mode: "bonus",
    bonusType: "blue",
    left: 91,
    accel: 2,
    accelLeft: 3,
    attack: null,
    forced: 2,
  });
});
test("追加貸し出しを確認またはキャンセルしても実際の残高・借入・予約・回転は不変", async ({
  page,
}) => {
  await forceNext(page, "bell");
  await page.click("#lowerPanel");
  await page.keyboard.press("2");
  await forceNext(page, "premium");
  const before = await read(page);
  for (const button of ["#cancelCreditPreview", "#borrow"]) {
    await openDebug(page, "films");
    await page.click("#previewCredit");
    await expect(page.locator("#panel")).toContainText(
      "安心めるちゃもクレジット",
    );
    await expect(page.locator("#panel")).toContainText("所持 0 枚");
    await expect(page.locator("#creditPreviewNote")).toContainText(
      "プレビュー",
    );
    await page.click(button);
    await expect(page.locator("#panel")).toBeHidden();
    await expect(page.locator("#coins")).toHaveText(String(before.s.coins));
    await expect(page.locator(".spinning")).toHaveCount(2);
    expect(await read(page)).toEqual(before);
  }
});
test("擬似導光板は遊技記録に影響せず単独で一度だけ点灯する", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await forceNext(page, "blue");
  const before = await read(page);
  await openDebug(page, "films");
  await page.click("#previewGuide");
  const plate = page.locator(".lcd > .light-guide");
  await expect(plate).toHaveCount(1);
  await expect(plate).toHaveCount(0);
  expect(await read(page)).toEqual(before);
});
