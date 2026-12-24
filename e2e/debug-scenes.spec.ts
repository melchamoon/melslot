import type { Page } from "@playwright/test";
import type { Snapshot } from "../src/engine/types.ts";
import { acceptAward, pauseAwardClock } from "./award-controls.ts";
import {
  choose,
  forceNext,
  moveTo,
  openConditions,
  openDebug,
  pressScene,
  pressTile,
  setCondition,
  submitDetails,
  toggleAuto,
} from "./debug.ts";
import { sealRecord } from "../src/save-codec.ts";
import { productionURL } from "./ports.ts";
import { observeTakes, playLog, readyTakes } from "./takes.ts";
import { expect, test } from "./fixtures.ts";

const saved = (page: Page): Promise<Snapshot> =>
  page.evaluate(() => JSON.parse(window.testSave.getItem("melslot.v3") ?? ""));
const pull = (page: Page) => page.click("#lowerPanel");
async function stop(page: Page, order = "123") {
  for (const key of order) await page.keyboard.press(key);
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
    await openDebug(page, "run");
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
  await choose(page, "autoSpeed", 2);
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
test("320pxで見どころの条件を開いても元の予約を残し、調整してからすぐに移動できる", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await forceNext(page, "bell");
  await openConditions(page, "scene:st-unison");
  await expect(page.locator("#drawSheetTitle")).toHaveText(
    "アンコールST・アルティメットユニゾン",
  );
  await expect(page.locator("#drawGuide")).toContainText("アンコールSTで4G");
  await expect(page.locator("#draw-phase")).toHaveValue("st");
  await expect(page.locator("#draw-move")).toHaveValue("6");
  await setCondition(page, "move", "3");
  await expect(page.locator("#draw-holdTotal")).toHaveValue("3");
  expect(
    await page
      .locator("#drawSheet .sheet-body")
      .evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1);
  expect((await saved(page)).debug?.force).toBe("bell");
  await page.keyboard.press("Escape");
  await expect(page.locator("#drawSheet")).toBeHidden();
  await expect(page.locator("#debugPanel")).toBeVisible();
  await expect(page.locator("#debugQueue")).toHaveText("押し順ベル");
  await openConditions(page, "scene:st-unison");
  await setCondition(page, "move", "3");
  await page.click("#queueFlag");
  await page.reload();
  await openDebug(page);
  await expect(page.locator("#debugQueue")).toHaveText("通常抽選");
  const { s, debug } = await saved(page);
  expect(debug?.force).toBe("");
  expect(debug?.details).toBeUndefined();
  expect(s).toMatchObject({
    mode: "rush",
    phase: "st",
    spin: null,
    hold: { total: 3, left: 3 },
  });
});
test("回転中に別の見どころを押すとリセットして予約し、次のレバーまで元に戻せる", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await observeTakes(page);
  await pressScene(page, "park-red");
  await openDebug(page);
  await expect(page.locator('[data-draw="scene:park-red"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator("#undoRow")).toBeVisible();
  await page.reload();
  await readyTakes(page);
  await pull(page);
  // The entrance and the red line have a lever each, and so do their sounds.
  const cues = async () =>
    (await playLog(page))
      .map(({ key }) => key)
      .filter((key) => key === "nightPark" || key === "hotDialogue");
  await expect(
    page.locator("main[data-location=night-park] .lyric[data-park=normal]"),
  ).toBeVisible();
  await expect.poll(cues).toEqual(["nightPark"]);
  await stop(page);
  await pull(page);
  await expect(
    page.locator("main[data-location=night-park] .lyric[data-park=red]"),
  ).toBeVisible();
  await expect.poll(cues).toEqual(["nightPark", "hotDialogue"]);
  await stop(page, "1");
  await page.reload();
  const before = await saved(page);
  const reset = async () => {
    await pressScene(page, "training-room");
    await expect(page.locator(".spinning")).toHaveCount(0);
    const { s, debug } = await saved(page);
    expect(s).toMatchObject({
      games: 1,
      coins: 494,
      forced: 2,
      mode: "normal",
      spin: null,
      cue: null,
    });
    expect(debug?.force).toBe("boost");
  };
  await reset();
  // Trying one more place keeps the way back to the first game.
  await moveTo(page, "river");
  await openDebug(page);
  await page.click("#undoReset");
  await expect(page.locator(".spinning")).toHaveCount(2);
  expect(await saved(page)).toEqual(before);
  await reset();
  await page.reload();
  await pull(page);
  expect((await saved(page)).s.spin?.boostView).toBe("first");
  await openDebug(page);
  await expect(page.locator("#undoRow")).toBeHidden();
});
test("ボーナス中や回転中でも、ST・練習・特訓場はリセットして押した時点で開く", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  // The wider window opens the panel by itself and takes its button away.
  await expect(page.locator("#debugPanel")).toBeVisible();
  await pressTile(page, "flag:judge");
  await expect(page.locator("#suspense")).toBeVisible();
  await expect(page.locator("#undoText")).toHaveText(
    "「LIVE JUDGE」へ移動しました",
  );
  await pull(page);
  const main = page.locator("main");
  await submitDetails(page, "flag:at", { phase: "main", left: "21" });
  await expect(main).toHaveAttribute("data-mode", "rush");
  await expect(page.locator("#count")).toContainText("21");
  await expect(page.locator(".spinning")).toHaveCount(0);
  await pull(page);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await stop(page, "1");
  await pressTile(page, "flag:practice8");
  await expect(main).toHaveAttribute("data-mode", "normal");
  await expect(page.locator("#practiceBoard")).toBeVisible();
  await expect(page.locator(".spinning")).toHaveCount(0);
  await pressTile(page, "flag:songDrum");
  await expect(page.locator(".scene-cut")).toHaveCount(1);
  await expect(page.locator("#practiceBoard")).toBeHidden();
  await pressTile(page, "flag:boost");
  await expect(main).toHaveAttribute("data-location", "training-room");
  await pressTile(page, "flag:park");
  await expect(main).toHaveAttribute("data-location", "night-park");
  await expect(page.locator("#debugQueue")).toHaveText("通常抽選");
  // A small role waits for the lever of the place on the screen.
  await pressTile(page, "flag:cherry");
  await expect(main).toHaveAttribute("data-location", "night-park");
  await expect(page.locator("#debugQueue")).toHaveText("通常チェリー");
});
test("和楽器セッションの合奏突破後に別の見どころへ切り替えられる", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await pressScene(page, "extra");
  await page.reload();
  await openDebug(page);
  await expect(page.locator("#debugQueue")).toHaveText(
    "和楽器セッション・合奏突破",
  );
  await expect(page.locator("#drawSummary")).toContainText("セッション柄");
  if (await page.locator("#debugClose").isVisible())
    await page.click("#debugClose");
  await pull(page);
  for (const key of "312") {
    await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
    await stop(page, key);
  }
  expect((await saved(page)).s).toMatchObject({
    verdict: { kind: "upper" },
  });
  await pull(page);
  await expect(page.locator(".frame")).toHaveAttribute("data-reveal");
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0, {
    timeout: 8000,
  });
  await pressScene(page, "park-duo");
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(0);
  expect((await saved(page)).s).toMatchObject({
    mode: "normal",
    verdict: null,
    spin: null,
  });
  await pull(page);
  await expect(page.locator("main[data-location=night-park]")).toBeVisible();
});
test("見どころの青7は次のレバーで STAR MINE を始め、止めた筒に玉を込める", async ({
  page,
}) => {
  await pressScene(page, "judge-blue");
  for (let i = 0; i < 2; i++) {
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
  expect((await saved(page)).s.amount).toBeNull();
  await pull(page);
  const stage = page.locator("#skyView");
  await expect(stage).toBeVisible();
  await expect(page.locator("#judgeView")).toBeHidden();
  expect((await saved(page)).s.amount).toMatchObject({ games: 0, value: 0 });
  await stop(page);
  const { amount } = (await saved(page)).s;
  expect(amount).toMatchObject({ kind: "blue", games: 1, value: 0 });
  expect(amount!.stock.map((shells) => shells.length)).toEqual([1, 1, 1]);
  await expect(stage).toHaveAttribute("data-total", "0");
});
test("ローカルの予約を本番へ持ち込んでも見どころ・強制抽選は無効", async ({
  page,
}) => {
  await pressScene(page, "extra");
  const snapshot = await saved(page);
  expect(snapshot.debug?.force).toBe("extra");
  await page.goto(productionURL);
  await page.evaluate(
    (raw) => localStorage.setItem("melslot.v3", raw),
    sealRecord(JSON.stringify(snapshot), "save", true),
  );
  await page.reload();
  await expect(
    page.locator("[data-draw],[data-visit],#undoReset,#resetState,#debugPanel"),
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
  await pressScene(page, "rare-navigation");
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
  await forceNext(page, "redBell");
  await pull(page);
  await expect(nav.locator("> span[data-nav]:visible")).toHaveCount(3);
  await expect(nav).not.toHaveAttribute("data-rare");
  expect(await count()).toBe(0);
});

test("見どころからSTの復活を必殺技から予約し、失敗画面の復元後も時間逆行する", async ({
  page,
}) => {
  await openConditions(page, "scene:st-fixed");
  await setCondition(page, "move", "3");
  await setCondition(page, "holdLeft", "1");
  await page.click("#queueFlag");
  const { s, debug } = await saved(page);
  expect(debug).toMatchObject({ fixedStory: true, force: "" });
  expect(s.hold).toMatchObject({ move: 3, total: 3, left: 1, revival: "win" });
  for (let i = 0; i < 2; i++) {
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
