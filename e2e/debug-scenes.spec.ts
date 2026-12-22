import type { Page } from "@playwright/test";
import type { Snapshot } from "../src/engine/types.ts";
import { acceptAward, pauseAwardClock } from "./award-controls.ts";
import { expectAwardWidth } from "./award-motion.ts";
import { forceNext, openDebug, toggleAuto } from "./debug.ts";
import { sealRecord } from "../src/save-codec.ts";
import { productionURL } from "./ports.ts";
import { observeTakes, playLog, readyTakes } from "./takes.ts";
import { expect, test } from "./fixtures.ts";

const saved = (page: Page): Promise<Snapshot> =>
  page.evaluate(() => JSON.parse(window.testSave.getItem("melslot.v3")!));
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
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.goto("/");
});
test("内部状態リセットで通常時0Gに戻り、ボーナス途中でも累計と設定を保持する", async ({
  page,
}) => {
  await pauseAwardClock(page);
  async function reset() {
    await openDebug(page, "draw");
    const before = await saved(page);
    await page.click("#resetState");
    const after = await saved(page);
    for (const k of [
      "games",
      "coins",
      "loan",
      "at",
      "hits",
      "cz",
      "totalIn",
      "totalOut",
      "forced",
      "history",
      "graph",
      "lives",
      "meters",
      "setting",
    ] as const)
      expect(after.s[k]).toEqual(before.s[k]);
    expect(after.s).toMatchObject({
      mode: "normal",
      since: 0,
      left: 0,
      spin: null,
      live: null,
      bonusType: "",
      verdict: null,
      judge: null,
      bet: false,
      replay: false,
    });
    expect(after.debug).toMatchObject({ force: "" });
    expect(after.debug?.details).toBeUndefined();
    expect(after.debug?.inFlight).toBeUndefined();
    await expect(page.locator("#count")).toHaveText("0 G");
    await expect(page.locator("#lowerPanel")).toHaveAttribute(
      "data-action",
      "start",
    );
    await expect(page.locator(".spinning,.frame[data-reveal]")).toHaveCount(0);
    await expect(page.locator("#auto")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  }

  await forceNext(page, "miss", 4);
  await pull(page);
  await stop(page);
  expect((await saved(page)).s.since).toBe(1);
  await reset();
  await forceNext(page, "at");
  await pull(page);
  await stop(page);
  await acceptAward(page, "paused");
  await stop(page, "1");
  expect((await saved(page)).s).toMatchObject({
    mode: "bonus",
    bonusType: "opening",
    spin: { stopped: [0] },
  });
  await forceNext(page, "cz");
  await openDebug(page, "run");
  await page.selectOption("#autoSpeed", "2");
  await toggleAuto(page);
  await expect(page.locator("#auto")).toHaveAttribute("aria-pressed", "true");
  await reset();
  expect((await saved(page)).debug?.autoSpeed).toBe(2);
  await page.clock.fastForward(5000);
  await page.reload();
  await expect(page.locator("#count")).toHaveText("0 G");
  await expect(page.locator("#games")).toHaveText("2");
  await expect(page.locator("#queued")).toBeEmpty();
  await pull(page);
  await expect(page.locator("#count")).toHaveText("1 G");
  expect((await saved(page)).s.spin?.forced).toBe(false);
});
test("320pxで見どころを比較し、元の予約を残したまま詳細を調整。予約後も解除できる", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await forceNext(page, "bell");
  await choose(page, "st-unison");
  await expect(page.locator("#sceneImpact")).toContainText("所持メダル・履歴");
  await expect(page.locator("#sceneImpact")).toContainText(
    "見るだけなら「演出」",
  );
  await expect(page.locator("#sceneChoice optgroup")).toHaveCount(7);
  await expect(page.locator("#sceneChoice option")).toHaveCount(24);
  await expect(page.locator("#sceneGuide")).toContainText("アンコールSTで4G");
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
  await expect(page.locator("#draw-move")).toHaveValue("6");
  await expect(page.locator("#draw-holdTotal")).toHaveValue("4");
  await page.selectOption("#draw-move", "3");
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
  await choose(page, "training-room");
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
test("見どころの青7は1G目を0枚で始め、第3停止で上乗せする", async ({
  page,
}) => {
  await reserve(page, "judge-blue");
  for (let i = 0; i < 3; i++) {
    await pull(page);
    await expect(page.locator(".spinning")).toHaveCount(3, { timeout: 10000 });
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
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0, {
    timeout: 10000,
  });
  await pull(page);
  for (const key of ["", "1", "2", "3"]) {
    if (key) await stop(page, key);
    await expect(page.locator(".judge-value")).toHaveText("0");
  }
  await expect(page.locator(".judge-add")).toHaveText("＋50");
  await expectAwardWidth(page.locator(".judge-add"), (0.6 / 3) * 2);
  expect((await saved(page)).s.amount).toMatchObject({ games: 1, value: 50 });
  await pull(page);
  await expect(page.locator(".judge-value")).toHaveText("50");
});
test("ローカルの予約を本番へ持ち込んでも見どころ・強制抽選は無効", async ({
  page,
}) => {
  await reserve(page, "high");
  const snapshot = await saved(page);
  expect(snapshot.debug?.force).toBe("high");
  await page.goto(productionURL);
  await page.evaluate(
    (raw) => localStorage.setItem("melslot.v3", raw),
    sealRecord(JSON.stringify(snapshot), "save", true),
  );
  await page.reload();
  await expect(
    page.locator(
      "#drawScenes,#sceneChoice,#reserveScene,#resetState,#debugPanel",
    ),
  ).toHaveCount(0);
  await pull(page);
  const { s, debug } = await saved(page);
  expect(debug).toBeUndefined();
  expect(s.spin?.forced).toBeFalsy();
  expect(s.mode).toBe("normal");
});

test("見どころからびっくりナビを表示し、停止と再読み込みで残りのリールだけに出す", async ({
  page,
}, info) => {
  await observeTakes(page);
  await page.reload();
  await readyTakes(page);
  const count = async () =>
    (await playLog(page)).filter(({ key }) => key === "rareNav").length;
  await reserve(page, "rare-navigation");
  await pull(page);
  await stop(page);
  await forceNext(page, "cherry");
  await pull(page);
  const nav = page.locator("#bonusOrder");
  const plates = nav.locator('> span[data-nav="!"]');
  await expect(nav).toHaveAccessibleName("びっくりナビ、レア小役成立");
  await expect(plates).toHaveCount(3);
  await expect.poll(count).toBe(1);
  await expect(plates.first()).toHaveCSS("--hot", "#f73eb3");
  await page.screenshot({ path: info.outputPath("rare-navigation.png") });
  await expect(plates.locator(".bang:visible")).toHaveCount(3);
  await expect(plates.locator(".number:visible, .lead:visible")).toHaveCount(0);
  await expect(
    page.locator(".stops button[data-nav], .stops button.next"),
  ).toHaveCount(0);
  await stop(page, "3");
  await expect(plates).toHaveCount(2);
  expect(await count()).toBe(1);
  await page.reload();
  await readyTakes(page);
  await expect(plates).toHaveCount(2);
  await expect(nav).not.toHaveAttribute("data-motion", "enter");
  expect(await count()).toBe(0);
  await stop(page, "12");
  await expect(nav).toBeHidden();
  await forceNext(page, "orderBell");
  await pull(page);
  await expect(nav.locator("> span[data-nav]:visible")).toHaveCount(3);
  await expect(nav).not.toHaveAttribute("data-rare");
  expect(await count()).toBe(0);
});

test("見どころからSTの復活を必殺技から予約し、失敗画面の復元後も時間逆行する", async ({
  page,
}) => {
  await openDebug(page, "draw");
  await page.click("#drawScenes summary");
  await page.selectOption("#stStart", "move");
  await page.selectOption("#stResult", "overturn");
  await page.selectOption("#stTechnique", "3");
  await expect(page.locator("#stRoute")).toHaveValue("33");
  await expect(page.getByRole("combobox", { name: "復活演出" })).toHaveCount(0);
  await expect(page.locator("#stPreviewSummary")).toHaveText(
    "時間逆行 → アルティメットユニゾン",
  );
  await page.click("#reserveRevival");
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press("Space");
    await stop(page);
  }
  await page.reload();
  await expect(page.locator("#failure")).toContainText("チャレンジ失敗");
  await page.keyboard.press("Space");
  await expect(page.locator(".st-revival b")).toHaveText("今のはノーカン！");
  await expect(page.locator("#stStory[data-pursuit] > b")).toHaveText(
    "アルティメットユニゾン",
  );
  await expect(page.locator(".lcd")).toHaveAttribute("data-st-level", "5");
});
