import type { Page } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import { playGame } from "../test/support.ts";
import { finishReveal } from "./award-controls.ts";
import { driveAward } from "./award-state.ts";
import { forceDetails, forceNext } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { seedSave } from "./save.ts";
import { failureBaseline, failureWords } from "../src/titles/scenes/retry.ts";
import { observeTakes, playLog, readyTakes } from "./takes.ts";
import { freeze, playTitles, readyTitles } from "./title-stage.ts";

const lever = (page: Page) => page.keyboard.press("Space");
async function stop(page: Page) {
  for (const key of "123") await page.keyboard.press(key);
}
async function turn(page: Page) {
  await lever(page);
  await stop(page);
}
/** Begins without a title that stays: it would draw while the others wait. */
async function open(page: Page, s: GameState = initial()) {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.clock.install({ time: Date.UTC(2026, 11, 24) });
  await playTitles(page);
  await observeTakes(page);
  await seedSave(page, { s, sound: true }, 0.98);
  await page.goto("/");
  await readyTakes(page);
  await readyTitles(page);
  await freeze(page);
}
const now = (page: Page) => page.evaluate(() => performance.now());
/** The sounds from that moment on, each with the milliseconds since then. */
async function heard(page: Page, since: number) {
  return (await playLog(page))
    .filter(({ at }) => at >= since)
    .map(({ key, at }) => [key, Math.round(at - since)]);
}
const takeOf = async (page: Page, cue: string) =>
  (await playLog(page)).find(({ key }) => key === cue);
/** Up to the card of the next award, whose title has just begun. */
async function award(page: Page, flag: string) {
  await forceNext(page, flag);
  await turn(page);
  await lever(page);
  await finishReveal(page, "paused");
  return page.locator("#awardArt > .title-card");
}

// The clock of the test takes one millisecond over a timer of zero.
const opening = ["sessionTitle", 1];
for (const [flag, title, blows] of [
  ["cz", "session", [opening]],
  ["high", "superSession", [opening, ["superSessionTitle", 1333]]],
  ["extra", "wagakki", [["wagakkiTitle", 387]]],
  ["judge", "bonusFixed", []],
] as const)
  test(`${flag}の題字は打撃の瞬間にだけ音を重ね、復元では完成形から音を出さない`, async ({
    page,
  }) => {
    await open(page);
    const card = await award(page, flag);
    await expect(card).toHaveAttribute("data-title", title);
    await expect(card).toHaveAttribute("data-plays");
    await expect(card).not.toHaveAttribute("data-still");
    const shown = await now(page);
    await page.clock.runFor(2000);
    expect(await heard(page, shown)).toEqual(blows);
    await expect(card.locator("canvas")).toHaveCount(1);
    await page.clock.resume();
    await page.reload();
    await readyTakes(page);
    await expect(page.locator("#awardArt")).toHaveAttribute("data-restored");
    await expect(card.locator("canvas")).toHaveCount(1, { timeout: 20000 });
    await expect(card).not.toHaveAttribute("data-plays");
    await expect(card).not.toHaveAttribute("data-still");
    await freeze(page);
    await page.clock.runFor(2000);
    expect(await playLog(page)).toEqual([]);
  });

test("超セッションは乱入の瞬間まで通常のセッションと同じ絵と予告を見せる", async ({
  page,
}) => {
  await open(page);
  const card = await award(page, "high");
  const art = page.locator("#awardArt");
  // The picture may still be loading: it fades in on the clock of the machine.
  const seen = () =>
    art
      .locator("> img")
      .evaluateAll((pictures) =>
        pictures
          .filter((picture) => getComputedStyle(picture).opacity !== "0")
          .map((picture) => picture.getAttribute("src")),
      );
  await page.clock.runFor(1333);
  await expect(art).toHaveAttribute("data-tone", "aqua");
  await expect.poll(seen).toEqual(["./assets/cz-entry.jpg"]);
  const usual = card.locator(".award-caption[aria-hidden]");
  await expect(usual).toHaveText("セッション成功でボーナス！？");
  // Nor may the words that are read out give it away.
  const crown = card.locator("b").first();
  await expect(crown).toHaveText("超");
  await expect(crown).toHaveAttribute("aria-hidden", "true");
  const rings = await takeOf(page, "sessionTitle");
  expect(rings).toBeDefined();
  expect(rings?.stop).toBeUndefined();
  await page.clock.runFor(1);
  expect((await takeOf(page, "sessionTitle"))?.fade).toBeCloseTo(0.05, 2);
  await expect(crown).not.toHaveAttribute("aria-hidden");
  await expect(art).toHaveAttribute("data-tone", "rose");
  await expect.poll(seen).toEqual(["./assets/high-entry.jpg"]);
});

for (const [flag, key] of [
  ["cz", "sessionTitle"],
  ["high", "superSessionTitle"],
] as const)
  test(`${flag}の題字の音は次のゲームの停止まで余韻を残し、メニューを開くと消える`, async ({
    page,
  }) => {
    await open(page);
    const card = await award(page, flag);
    await page.clock.runFor(1500);
    // The reels of the award itself, then the first game of the session.
    await stop(page);
    await turn(page);
    await page.clock.runFor(200);
    await expect(card).toHaveCount(0);
    const rings = await takeOf(page, key);
    expect(rings).toBeDefined();
    expect(rings?.stop).toBeUndefined();
    await page.click("#menu");
    await expect
      .poll(async () => (await takeOf(page, key))?.stop)
      .toBeDefined();
  });

test("動きを減らす設定では超の題字と絵を最初から止めて見せ、打撃の音も出さない", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  const card = await award(page, "high");
  await expect(card).toHaveAttribute("data-still");
  await expect(card).not.toHaveAttribute("data-plays");
  await expect(card.locator("canvas")).toHaveCount(1);
  const art = page.locator("#awardArt");
  await expect(art).toHaveAttribute("data-tone", "rose");
  await expect(art.locator("> img")).toHaveCount(1);
  await expect(art.locator("> img")).toHaveAttribute(
    "src",
    /high-entry[.]jpg$/,
  );
  const shown = await now(page);
  await page.clock.runFor(2000);
  expect(await heard(page, shown)).toEqual([]);
});

/** Where the failure screen writes もう一歩…, in pixels of the LCD. */
function written() {
  const lcd = document.querySelector(".lcd")!.getBoundingClientRect();
  const failure = document.querySelector("#failure")!;
  for (const motion of failure.getAnimations({ subtree: true }))
    motion.finish();
  const words = failure.querySelector("b")!;
  // The slant leans on the line below, so measure the letters upright.
  words.style.transform = "none";
  const letters = [];
  const walker = document.createTreeWalker(words, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode())
    if (walker.currentNode instanceof Text) texts.push(walker.currentNode);
  for (const text of texts) {
    const size = parseFloat(getComputedStyle(text.parentElement!).fontSize);
    // WebKit widens the box of a range to whole pixels, so give each letter a
    // box of its own.
    const boxes = Array.from(text.data, (letter) => {
      const box = document.createElement("i");
      box.style.cssText = "display: inline-block; font-style: inherit";
      box.textContent = letter;
      return box;
    });
    text.replaceWith(...boxes);
    for (const box of boxes) {
      const { left, width } = box.getBoundingClientRect();
      letters.push({ left: left - lcd.left, width, size });
    }
    boxes[0].before(text);
    for (const box of boxes) box.remove();
  }
  const foot = document.createElement("i");
  foot.style.display = "inline-block";
  words.append(foot);
  const baseline = foot.getBoundingClientRect().bottom - lcd.top;
  foot.remove();
  words.style.transform = "";
  return { letters, baseline, wide: lcd.width };
}
test("「もう一回！」は失敗画面の「もう一歩…」を1文字ずつ差し替えてから練習へ移る", async ({
  page,
}) => {
  await open(page);
  await forceDetails(page, "fail8", {
    songGame: "3",
    game: "8",
    route: "retry",
    prize: "",
  });
  for (let game = 0; game < 3; game++) await turn(page);
  const failure = page.locator("#failure b");
  await expect(failure).toHaveText("もう一歩…");
  // The drawn letters begin exactly where the screen has its own.
  const { letters: places, baseline, wide } = await page.evaluate(written);
  expect(places).toHaveLength(failureWords.length);
  for (const [i, { left, width, size }] of failureWords.entries()) {
    expect(places[i].left).toBeCloseTo(left * wide, 0);
    expect(places[i].width).toBeCloseTo(width * wide, 0);
    expect(places[i].size).toBeCloseTo(size * wide, 0);
  }
  // The browser rounds the line itself to whole pixels.
  expect(Math.abs(baseline - failureBaseline * wide)).toBeLessThan(1);
  const pulled = await now(page);
  await lever(page);
  const title = page.locator('.title-card[data-title="retry"]');
  await expect(title.locator("canvas")).toHaveCount(1);
  const cut = page.locator('.scene-cut[data-cut="retry"]');
  const letters = cut.locator('[data-caption="b"] i');
  await expect(letters).toHaveText(Array.from("もう一歩…"));
  // The new letters start from 歩, so the old ones leave in that order.
  const times = await letters.evaluateAll((boxes) =>
    boxes.map((box) => parseFloat(box.style.getPropertyValue("--relit"))),
  );
  expect(Math.min(...times)).toBe(times[3]);
  const rise = (await heard(page, pulled)).find(
    ([key]) => key === "practiceRetry",
  );
  expect(Number(rise?.[1])).toBeCloseTo(120, -1);
  await page.clock.runFor(1204);
  await expect(cut).toHaveCount(1);
  await page.clock.runFor(1);
  await expect(cut).toHaveCount(0);
  await page.clock.runFor(1424);
  await expect(title).toHaveCount(1);
  await page.clock.runFor(1);
  await expect(title).toHaveCount(0);
  await expect(page.locator("#practiceBoard")).toBeVisible();
});

test("BONUS STARTの開始音は文字の激突と同時に鳴り、題字は動き終わると退く", async ({
  page,
}) => {
  await open(page);
  await award(page, "at");
  await stop(page);
  const pulled = await now(page);
  await lever(page);
  const title = page.locator("#bonusStart");
  await expect(title).toHaveAttribute("data-title", /^prologue/);
  await expect(title).not.toHaveAttribute("data-still");
  const start = (await heard(page, pulled)).find(
    ([key]) => key === "bonusStart",
  );
  expect(Number(start?.[1])).toBeCloseTo(414, -1);
  await page.clock.runFor(2399);
  await expect(title).toHaveCount(1);
  await page.clock.runFor(1);
  await expect(title).toHaveCount(0);
});

test("DUAL DRIVEの題字は打撃ごとに音を重ね、1G目を待たせずに飛び去る", async ({
  page,
}) => {
  const s = driveAward("strong", 0.2);
  playGame(s, "miss", 0.2);
  await open(page, s);
  await lever(page);
  await page.clock.runFor(2900);
  const entry = page.locator("#driveEntry");
  await expect(entry).toHaveAttribute("data-strike", "");
  await expect(entry).not.toHaveAttribute("data-still");
  const struck = await now(page);
  await page.clock.runFor(2599);
  await expect(entry).toHaveCount(1);
  expect(await heard(page, struck)).toEqual([
    ["sirenHigh", 0],
    ["jackpotHit", 930],
    ["episodeHit", 1540],
    ["skyBoom", 2590],
  ]);
  await page.clock.runFor(1);
  await expect(entry).toHaveCount(0);
  await expect(page.locator("#lowerPanel")).toBeEnabled();
  const title = page.locator('.title-card[data-title="dualDrive"]');
  await page.clock.runFor(699);
  await expect(title).toHaveCount(1);
  await page.clock.runFor(1);
  await expect(title).toHaveCount(0);
});
