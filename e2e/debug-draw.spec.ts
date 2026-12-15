import { expectMarks } from "./practice-marks.ts";
import type { Page } from "@playwright/test";
import type { Snapshot } from "../src/engine/types.ts";
import { forceDetails, forceNext, openDebug, selectFlag } from "./debug.ts";
import { test, expect } from "./fixtures.ts";
async function read(page: Page) {
  return page.evaluate((): Snapshot =>
    JSON.parse(localStorage.getItem("melslot.v2")!),
  );
}
async function play(page: Page) {
  await page.click("#lowerPanel");
  for (const key of ["1", "2", "3"]) await page.keyboard.press(key);
}
test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.click("#menu");
  await page.emulateMedia({ reducedMotion: "reduce" });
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
test("詳細欄は予約を消化しても残り、同じ条件や一部を変えた条件で再予約できる", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await expect(page.locator("#debugPanel")).toBeVisible();
  await forceDetails(page, "boost", { boost: "18" });
  const boost = page.locator("#draw-boost");
  await page.click("#lowerPanel");
  await expect(page.locator("#queued")).toBeEmpty();
  await expect(page.locator("#debugQueue")).toHaveText("通常抽選");
  await expect(page.locator("#useDetails")).toBeChecked();
  await expect(boost).toBeVisible();
  await expect(boost).toHaveValue("18");
  for (const key of "123") await page.keyboard.press(key);
  await expect(page.locator("#games")).toHaveText("1");
  expect((await read(page)).debug?.details).toBeUndefined();

  await page.click("#queueFlag");
  expect((await read(page)).debug?.details?.boost).toBe("18");
  await play(page);
  await expect(page.locator("#queued")).toBeEmpty();
  await expect(boost).toHaveValue("18");
  await boost.fill("17");
  await page.click("#queueFlag");
  expect((await read(page)).debug?.details?.boost).toBe("17");
});
test("通常時に押し順ベルを1G予約し、再読込後も押し順で払い出す", async ({
  page,
}) => {
  await openDebug(page, "draw");
  await page.click('[data-force-group="bell"]');
  await page.selectOption("#force", { label: "押し順ベル" });
  await page.click("#queueFlag");
  await expect(page.locator("#queued")).toContainText("押し順ベル");
  await page.reload();
  await page.evaluate(() => {
    Math.random = () => 0.94;
  });
  await page.click("#lowerPanel");
  await expect(page.locator("main")).toHaveAttribute("data-mode", "normal");
  const order = page.locator("#bonusOrder");
  await expect(order).toHaveAccessibleName("停止順 右、中、左");
  await expect(page.locator("#queued")).toBeEmpty();
  await page.keyboard.press("3");
  await page.reload();
  await expect(order).toHaveAccessibleName("停止順 中、左");
  for (const key of "21") await page.keyboard.press(key);
  await expect(page.locator("#pay")).toHaveText("15");
  await page.click("#lowerPanel");
  await expect(order).toBeHidden();
  expect((await read(page)).s.forced).toBe(1);
});
test("後半の練習回数・目盛りを指定し、予約前と回転途中の保存を分離する", async ({
  page,
}, info) => {
  await forceDetails(page, "retry16", {
    game: "12",
    track: "guitar",
    prize: "high",
    hint: "3",
    markFirst0: "3",
    markFirst2: "1",
    markFirst6: "2",
    mark0: "1",
    mark1: "2",
    mark2: "3",
  });
  await page.reload();
  await openDebug(page, "draw");
  await expect(page.locator("#force")).toHaveValue("retry16");
  await expect(page.locator("#drawSummary")).toContainText("12 G");
  await expect(page.locator("#draw-markFirst0")).toHaveValue("3");
  await expect(page.locator("#draw-markFirst2")).toHaveValue("1");
  await expect(page.locator("#draw-markFirst6")).toHaveValue("2");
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
      previous: [3, 0, 1, 0, 0, 0, 2, 0],
      continued: "retry",
      fixedTrack: "guitar",
      nextHint: 3,
    },
  });
  expect(after.debug?.force).toEqual("boost");
  await expect(page.locator("#practiceBoard")).toBeHidden();
  await page.click("#lowerPanel");
  await forceNext(page, "miss");
  const first = page.locator("#practicePrevious span");
  await expect(first).toHaveCount(8);
  await expectMarks(page, 16);
  await expect(first.first()).toHaveAttribute("data-color", "red");
  await expect(first.last()).toHaveAttribute("data-color", "white");
  await expect(
    page.locator(
      '#practiceBoard :is([data-color="red"],[data-color="green"],[data-color="blue"])',
    ),
  ).toHaveCount(6);
  await expect(page.locator("#practiceTotal")).toHaveCount(0);
  const board = await page.locator("#practiceBoard").boundingBox();
  const queued = await page.locator("#queued").boundingBox();
  if (!board || !queued) throw Error("missing practice or queue");
  expect(queued.y + queued.height).toBeLessThanOrEqual(board.y);
  for (const key of "123") await page.keyboard.press(key);
  expect((await read(page)).s.boost).toBe(18);
});
test("CZの5G目から指定した役・次レバーの停止で開始し途中停止を復元", async ({
  page,
}) => {
  await forceDetails(page, "high", {
    game: "5",
    role: "melon",
    result: "now",
    freeze: "red",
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
      nextFreeze: "red",
      stopped: [1],
    },
  });
  await page.keyboard.press("3");
  await expect(page.locator("#count")).toHaveText("残り 4 G");
  await expect(page.locator("#phrase")).toHaveCount(0);
  await page.keyboard.press("1");
  await expect(page.locator("#phrase")).toHaveCount(0);
  await expect(page.locator("#count")).toHaveText("残り 3 G");
  await expect(page.locator("#suspense")).toBeVisible();
  await page.keyboard.press("b");
  await expect(page.locator("#awardArt")).toBeVisible();
  await page.click("#lowerPanel");
  await expect(page.locator("#count")).toHaveText("残り 100 枚");
  expect((await read(page)).s).toMatchObject({
    mode: "bonus",
    bonusType: "opening",
    left: 100,
  });
});
test("CZの1G目から開始、当該Gだけ外す、最終G失敗と上位最終復活を選び分ける", async ({
  page,
}) => {
  await selectFlag(page, "cz");
  await page.check("#useDetails");
  await expect(page.locator("#draw-game option:checked")).toHaveText(
    "1Gから開始",
  );
  await expect(page.locator("#draw-result option")).toHaveText([
    "通常抽選",
    "即当選",
    "このGは非当選",
    "最終Gで失敗",
  ]);
  await page.selectOption("#draw-result", "miss");
  await page.click("#queueFlag");
  await play(page);
  await expect(page.locator("#count")).toHaveText("残り 7 G");
  await expect(page.locator("#phrase")).toHaveCount(0);
  await forceDetails(page, "cz", { result: "fail" });
  await page.reload();
  await play(page);
  expect((await read(page)).s.mode).toBe("normal");
  await forceNext(page, "miss");
  await page.click("#lowerPanel");
  await expect(page.locator("#failure b")).toHaveText("セッション失敗");
  await play(page);
  await expect(page.locator("#phrase")).toHaveCount(0);
  await forceDetails(page, "extra", { result: "revive" });
  await page.click("#lowerPanel");
  await expect(page.locator("#count")).toHaveText("残り 1 G");
  await expect(page.locator("#stage")).toHaveText("和楽器セッション");
  await expect(page.locator("#phrase")).toHaveCount(0);
  for (const key of "132") await page.keyboard.press(key);
  await expect(page.locator("#phrase")).toHaveCount(0);
  expect(["rush", "legend"]).toContain((await read(page)).s.mode);
});
test("STの区間・残りGと3つのストーリーを指定し、開始時のVだけを予約できる", async ({
  page,
}) => {
  await selectFlag(page, "hold");
  await expect(page.locator('[data-force-group="at"]')).toHaveText("ST");
  await expect(page.locator("#force option")).toHaveText([
    "通常ST",
    "上位ST",
    "ストーリー",
  ]);
  await page.check("#useDetails");
  await expect(page.locator("#draw-phase option")).toHaveText([
    "初回ST 20G",
    "前半ST 50G",
    "アンコールST 10G",
  ]);
  const left = page.locator("#draw-left");
  await expect(page.locator("#draw-story option")).toHaveText([
    "自動",
    "弱・消えたカウント",
    "中・アドリブの応酬",
    "強・最後のユニゾン",
  ]);
  for (const [phase, max] of [
    ["intro", "20"],
    ["main", "50"],
    ["st", "10"],
  ]) {
    await page.selectOption("#draw-phase", phase);
    await expect(left).toHaveAttribute("min", "1");
    await expect(left).toHaveAttribute("max", max);
    await expect(left).toHaveValue(max);
    await left.fill("1");
  }
  await page.selectOption("#draw-phase", "intro");
  await page.selectOption("#draw-rank", "top");
  await expect(page.locator("#draw-phase option")).toHaveText([
    "前半ST 50G",
    "アンコールST 10G",
  ]);
  await expect(left).toHaveValue("50");
  await page.selectOption("#draw-story", "count");
  await expect(page.locator("#draw-holdV")).toHaveCount(0);
  await page.selectOption("#draw-story", "unison");
  await page.selectOption("#draw-hold", "");
  await expect(page.locator("#draw-holdV")).toHaveCount(0);
  await page.selectOption("#draw-hold", "judge");
  for (const n of [2, 3, 4, 5]) {
    await page.selectOption("#draw-holdTotal", String(n));
    await expect(page.locator("#draw-holdLeft option")).toHaveCount(n);
    await expect(page.locator("#draw-holdLeft")).toHaveValue(String(n));
    await page.selectOption("#draw-holdLeft", "1");
  }
  await page.selectOption("#draw-holdV", "on");
  await expect(page.locator("#draw-holdTotal option")).toHaveText(["6 G"]);
  await expect(page.locator("#draw-holdLeft")).toHaveValue("6");
  await expect(page.locator("#draw-holdLeft option")).toHaveText([
    "6 G",
    "5 G",
    "4 G",
    "3 G",
  ]);
  await left.fill("21");
  await expect(page.locator("#drawFields")).not.toContainText(/AT|HOLD/);
  await page.click("#queueFlag");
  await page.reload();
  await expect(page.locator("#queued")).toContainText("ストーリー");
  await play(page);
  expect((await read(page)).s).toMatchObject({
    phase: "main",
    left: 21,
    upper: true,
    hold: {
      total: 6,
      left: 6,
      peak: 5,
      story: "unison",
      guaranteed: true,
      right: { floor: "double" },
    },
  });
  await expect(page.locator("#stStory[data-step='v']")).toBeVisible();
});

test("上位STの途中開始と、次のボーナス詳細を同時に記憶できる", async ({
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
  await forceDetails(page, "judge", { kind: "blue", outcome: "bell" });
  await page.reload();
  expect((await read(page)).debug).toMatchObject({
    force: "judge",
    details: { kind: "blue", outcome: "bell" },
  });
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
    mode: "rush",
    upper: true,
    judge: { step: "win" },
    forced: 2,
  });
});
test("追加貸し出しを確認またはキャンセルしても実際の残高・借入・予約・回転は不変", async ({
  page,
}) => {
  await forceNext(page, "bell");
  await page.click("#lowerPanel");
  await page.keyboard.press("2");
  await forceNext(page, "judge");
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
  const epoch = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: epoch });
  await page.clock.pauseAt(epoch + 60_000);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await forceNext(page, "judge");
  const before = await read(page);
  const plate = page.locator(".lcd > .light-guide");
  const preview = async () => {
    await openDebug(page, "films");
    await page.click("#previewGuide");
    await expect(plate).toHaveCount(1);
  };
  await preview();
  await page.clock.fastForward(1750);
  await expect(plate).toHaveCount(1);
  await preview();
  // Neither the first timeout nor the first preview may outlive a replay.
  await page.clock.fastForward(2999);
  await expect(plate).toHaveCount(1);
  await page.clock.fastForward(1);
  await expect(plate).toHaveCount(0);
  await expect(page.locator("#endPreview")).toBeDisabled();
  await preview();
  await openDebug(page, "films");
  await page.click("#endPreview");
  await expect(plate).toHaveCount(0);
  await preview();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(plate).toHaveCount(0);
  await expect(page.locator("#endPreview")).toBeDisabled();
  expect(await read(page)).toEqual(before);
});

test("小画面で8G分岐を切り替え、前半の色を後半直行・再読込・オート中も保持する", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await selectFlag(page, "practice16");
  await page.check("#useDetails");
  await page.selectOption("#draw-game", "8");
  await page.selectOption("#draw-mark0", "1");
  await page.selectOption("#draw-mark3", "2");
  await page.selectOption("#draw-mark6", "3");
  await page.selectOption("#draw-game", "16");
  const front = page.locator('.draw-marks[data-block="previous"]');
  await expect(front.locator("select")).toHaveCount(7);
  await expect(front.locator(".draw-boundary")).toContainText("8G白");
  await expect(page.locator("#draw-markFirst6")).toHaveValue("3");
  await expect(page.locator("#draw-mark0")).toHaveValue("0");
  await page.selectOption("#draw-route", "retry");
  await page.selectOption("#draw-route", "skip");
  await page.selectOption("#draw-game", "9");
  await expect(page.locator("#draw-mark0")).toHaveCount(0);
  await expect(page.locator("#draw-markFirst0")).toHaveValue("1");
  await expect(page.locator("#draw-markFirst3")).toHaveValue("2");
  const seventh = page.locator("#draw-markFirst6");
  await seventh.scrollIntoViewIfNeeded();
  await seventh.click({ trial: true });
  await seventh.selectOption("3");
  await expect(seventh).toBeInViewport();
  expect(
    await page
      .locator("#debug-draw")
      .evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1);
  await page.screenshot({ path: info.outputPath("color-options-mobile.png") });
  await page.click("#queueFlag");
  await play(page);
  await page.reload();
  await expect(page.locator("#practiceBoard")).toBeHidden();
  const prior = [1, 0, 0, 2, 0, 0, 3, 0];
  expect((await read(page)).s.cue?.course).toMatchObject({
    previous: prior,
    continued: "skip",
    marks: [],
  });
  await page.evaluate(() => {
    Math.random = () => 0.98;
  });
  await page.click("#lowerPanel");
  await expect(page.locator("#practicePrevious span")).toHaveCount(8);
  await expect(page.locator("#practiceTotal")).toHaveCount(0);
  await expectMarks(page, 16);
  const history = page.locator("#practicePrevious span");
  const colors = await history.evaluateAll((items) =>
    items.map((cell) => cell.getAttribute("data-color")),
  );
  expect(colors).toEqual([
    "blue",
    "white",
    "white",
    "green",
    "white",
    "white",
    "red",
    "white",
  ]);
  await openDebug(page, "run");
  await page.selectOption("#autoSpeed", "4");
  await page.selectOption("#autoLimit", "10");
  await page.click("#auto");
  await expect(page.locator("#games")).toHaveText("11", { timeout: 10_000 });
  await expect(page.locator("#auto")).toHaveAttribute("aria-pressed", "false");
  const after = await read(page);
  expect(after.s.cue?.course?.previous).toEqual(prior);
  expect(after.s.cue?.left).toBe(1);
});
