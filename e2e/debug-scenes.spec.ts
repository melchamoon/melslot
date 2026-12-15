import type { Page } from "@playwright/test";
import type { Snapshot } from "../src/engine/types.ts";
import { forceNext, openDebug } from "./debug.ts";
import { productionURL } from "./ports.ts";
import { expect, test } from "./fixtures.ts";

const saved = (page: Page): Promise<Snapshot> =>
  page.evaluate(() => JSON.parse(localStorage.getItem("melslot.v2")!));
const pull = (page: Page) => page.click("#lowerPanel");
async function stop(page: Page, order = "123") {
  for (const key of order) await page.keyboard.press(key);
}
async function choose(page: Page, id: string) {
  await openDebug(page, "draw");
  if (!(await page.locator("#drawScenes[open]").count()))
    await page.click("#drawScenes summary");
  await page.selectOption("#sceneChoice", id);
}
async function reserve(page: Page, id: string) {
  await choose(page, id);
  await page.click("#reserveScene");
}
async function moviesOff(page: Page) {
  await page.click("#menu");
  await page.selectOption("#moviesMode", "off");
  await page.click("#ok");
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.goto("/");
});
test("320pxで見どころを比較し、元の予約を残したまま詳細を調整。予約後も解除できる", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await forceNext(page, "bell");
  await choose(page, "st-unison");
  await expect(page.locator("#sceneImpact")).toContainText(
    "所持メダル・履歴・図鑑",
  );
  await expect(page.locator("#sceneImpact")).toContainText(
    "見るだけなら「演出」",
  );
  await expect(page.locator("#sceneChoice optgroup")).toHaveCount(7);
  await expect(page.locator("#sceneChoice option")).toHaveCount(21);
  await expect(page.locator("#sceneGuide")).toContainText("アンコールSTで5G");
  await expect(page.locator("#reserveScene")).toHaveText("予約を置き換え");
  await expect
    .poll(() =>
      page
        .locator("#sceneImage")
        .evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0),
    )
    .toBe(true);
  expect(
    await page
      .locator("#drawScenes")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  await page.click("#editScene");
  await expect(page.locator("#drawScenes")).toHaveJSProperty("open", false);
  await expect(page.locator("#force")).toHaveValue("hold");
  await expect(page.locator("#useDetails")).toBeChecked();
  await expect(page.locator("#draw-phase")).toHaveValue("st");
  await expect(page.locator("#draw-story")).toHaveValue("unison");
  await expect(page.locator("#draw-holdTotal")).toHaveValue("5");
  await page.selectOption("#draw-holdTotal", "3");
  expect((await saved(page)).debug?.force).toBe("bell");
  await page.click("#queueFlag");
  await page.reload();
  await openDebug(page, "draw");
  await expect(page.locator("#draw-holdTotal")).toHaveValue("3");
  await page.click("#cancelFlag");
  const { s, debug } = await saved(page);
  expect(debug?.force).toBe("");
  expect(debug?.details).toBeUndefined();
  expect(s).toMatchObject({ games: 0, coins: 500, forced: 0 });
});
test("1本停止から復帰した回転中に別の見どころを予約できる", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await reserve(page, "park-red");
  await openDebug(page, "draw");
  await expect(page.locator("#sceneChoice")).toBeVisible();
  await expect(page.locator("#sceneChoice")).toHaveValue("park-red");
  await expect(page.locator("#reserveScene")).toHaveText("予約を置き換え");
  await page.reload();
  await pull(page);
  await expect(
    page.locator("main[data-location=night-park] .lyric[data-park=red]"),
  ).toBeVisible();
  await stop(page, "1");
  await page.reload();
  await choose(page, "green-room");
  await expect(page.locator("#reserveScene")).toHaveText("リセットして予約");
  await page.click("#reserveScene");
  await expect(page.locator("#drawScenes")).toHaveJSProperty("open", true);
  await expect(page.locator(".spinning")).toHaveCount(0);
  const { s, debug } = await saved(page);
  expect(s).toMatchObject({
    games: 0,
    coins: 497,
    forced: 1,
    mode: "normal",
    spin: null,
    cue: null,
  });
  expect(debug?.force).toBe("boost");
  await page.reload();
  await pull(page);
  expect((await saved(page)).s.spin?.boostView).toBe("first");
});
test("超セッションのレバー停止中に別の見どころへ切り替えられる", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await reserve(page, "high");
  await page.reload();
  await openDebug(page, "draw");
  await page.click("#drawScenes summary");
  await expect(page.locator("#sceneChoice")).toHaveValue("high");
  await expect(page.locator("#sceneGuide")).toContainText("リール停止");
  if (await page.locator("#debugClose").isVisible())
    await page.click("#debugClose");
  await pull(page);
  for (const key of "312") {
    await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
    await stop(page, key);
  }
  expect((await saved(page)).s).toMatchObject({
    verdict: { kind: "opening" },
    czFreeze: "red",
  });
  await pull(page);
  await expect(page.locator(".frame")).toHaveAttribute("data-reveal", "freeze");
  await reserve(page, "park-duo");
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(0);
  expect((await saved(page)).s).toMatchObject({
    mode: "normal",
    verdict: null,
    spin: null,
    czFreeze: "",
  });
  await pull(page);
  await expect(page.locator("main[data-location=night-park]")).toBeVisible();
});
test("演出動画を切ったまま初回STの掛け合いを予約し、設定に合わないロックだけを避ける", async ({
  page,
}) => {
  await moviesOff(page);
  await choose(page, "extra");
  await expect(page.locator("#sceneBlocked")).toContainText("演出動画");
  await expect(page.locator("#reserveScene")).toBeDisabled();
  await reserve(page, "intro-answer");
  await pull(page);
  await stop(page);
  await page.reload();
  expect((await saved(page)).s).toMatchObject({
    phase: "intro",
    left: 20,
    hold: { story: "answer", left: 3 },
  });
  await pull(page);
  await expect(
    page.locator("#stStory[data-step='1'][data-story=answer] > b"),
  ).toHaveText("アドリブの応酬");
});
test("見どころの青7は1G目を0枚で始め、第3停止で上乗せする", async ({
  page,
}) => {
  await moviesOff(page);
  await reserve(page, "judge-blue");
  for (let i = 0; i < 3; i++) {
    await pull(page);
    await stop(page);
  }
  await expect(page.locator("#judgeView")).toHaveAttribute(
    "data-step",
    "ready",
  );
  await pull(page);
  await expect(page.locator("#judgeView[data-step=seven]")).toHaveAttribute(
    "data-kind",
    "blue",
  );
  await pull(page);
  for (const [key, value] of [
    ["", "0"],
    ["1", "0"],
    ["2", "0"],
    ["3", "50"],
  ]) {
    if (key) await stop(page, key);
    await expect(page.locator(".judge-value")).toHaveText(value);
  }
  expect((await saved(page)).s.amount).toMatchObject({ games: 1, value: 50 });
});
test("ローカルの予約を本番へ持ち込んでも見どころ・強制抽選は無効", async ({
  page,
}) => {
  await reserve(page, "high");
  const snapshot = await saved(page);
  expect(snapshot.debug?.force).toBe("high");
  await page.goto(productionURL);
  await page.evaluate(
    (data) => localStorage.setItem("melslot.v2", JSON.stringify(data)),
    snapshot,
  );
  await page.reload();
  await expect(
    page.locator("#drawScenes,#sceneChoice,#reserveScene,#debugPanel"),
  ).toHaveCount(0);
  await pull(page);
  const { s, debug } = await saved(page);
  expect(debug).toBeUndefined();
  expect(s.spin?.forced).toBeFalsy();
  expect(s.mode).toBe("normal");
});
