import type { Page } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import { period, stopCount, wrap } from "../src/engine/reels.ts";
import type { GameState } from "../src/engine/types.ts";
import { aimReel, stopReelAt } from "./aim-reel.ts";
import { finishReveal } from "./award-controls.ts";
import { forceNext } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { savedGame, seedSave } from "./save.ts";
import { observeTakes, playLog, readyTakes } from "./takes.ts";

const shot = "#cueShot";
const lyric = ".lcd > .lyric";

async function open(page: Page, state: Partial<GameState> = {}) {
  await page.setViewportSize({ width: 390, height: 844 });
  await observeTakes(page);
  await seedSave(
    page,
    { s: { ...initial(), since: 50, games: 50, ...state }, sound: true },
    0.98,
  );
  await page.goto("/");
  await readyTakes(page);
}
async function lever(page: Page) {
  await page.keyboard.press("Space");
  await expect(page.locator(".spinning")).toHaveCount(3);
}
async function press(page: Page, keys = "123") {
  for (const key of keys) await page.keyboard.press(key);
}
const keys = async (page: Page) => (await playLog(page)).map(({ key }) => key);

test("中段チェリーでは枠を出さず、次のレバーから虹枠と専用の絵で3ゲーム進み、宣言のまま逆回転へ入る", async ({
  page,
}, info) => {
  await open(page);
  const rim = page.locator("#pledge");
  await forceNext(page, "middleCherry");
  await lever(page);
  await expect(rim).toBeHidden();
  for (const [reel, line] of [
    [0, "ナギ、最高の予感がする！"],
    [1, "奇遇だね。私も。"],
    [2, "よし、ライブしよう！"],
  ] as const) {
    await aimReel(page, reel);
    await expect(page.locator(lyric)).toHaveText(line);
    await expect(rim).toBeHidden();
  }
  await expect(page.locator("#suspense")).toBeHidden();
  await expect(page.locator("#pledgeOmen")).toBeHidden();
  expect(await savedGame(page)).toMatchObject({
    mode: "normal",
    pledge: { left: 3, award: "judge" },
    verdict: null,
  });

  for (const [art, line] of [
    ["vow-drum", "ドラムは、まかせて！"],
    ["vow-guitar", "ギターは、まかせて。"],
  ]) {
    await lever(page);
    await expect(rim).toBeVisible();
    // The glow rests as long as the frame is hidden.
    expect(
      await rim.evaluate(
        (el) => getComputedStyle(el, "::before").animationPlayState,
      ),
    ).toBe("running");
    await expect(page.locator(shot)).toHaveAttribute("data-kind", art);
    await expect(page.locator(lyric)).toHaveText(line);
    await press(page);
    await expect(page.locator(lyric)).toHaveText(line);
    await page.reload();
    await expect(rim).toBeVisible();
    await expect(page.locator(shot)).toHaveAttribute("data-kind", art);
    await expect(page.locator(".pledge-light")).toHaveCount(0);
    await readyTakes(page);
  }

  await lever(page);
  await expect(page.locator(lyric)).toHaveText("二人そろえば？");
  await press(page, "12");
  await expect(page.locator(lyric)).toHaveText("負けなし。");
  const heard = (await keys(page)).length;
  await press(page, "3");
  const vow = page.locator('#suspense[data-motif="vow"]');
  await expect(vow).toHaveText("最高のライブ、見せてあげる！");
  await expect(page.locator(lyric)).toHaveText("");
  await expect(page.locator(".lcd > .focus-lines")).toBeHidden();
  const ending = (await keys(page)).slice(heard);
  expect(ending).toContain("victory");
  expect(ending).not.toContain("question");
  await page.locator(".lcd").screenshot({ path: info.outputPath("vow.png") });

  // The picture never steps back on the way to the award.
  const zoom = () =>
    page
      .locator(shot + " > img")
      .evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a);
  await expect.poll(zoom).toBeCloseTo(1.12, 2);
  await page.keyboard.press("Space");
  await expect(page.locator(".frame")).toHaveAttribute("data-reveal", "align");
  await expect(page.locator(shot)).toHaveAttribute("data-kind", "vow-duo");
  await expect(rim).toBeVisible();
  expect(await zoom()).toBeCloseTo(1.12, 2);
  await finishReveal(page);
  await expect(page.locator(shot)).toHaveCount(0);
  await expect(rim).toBeHidden();
  await expect(page.locator("#stage")).toHaveText("ボーナス");
  expect(await savedGame(page)).toMatchObject({
    mode: "rush",
    judge: { step: "win", floor: "bonus" },
  });
});

for (const award of ["judge", "legend"] as const)
  test(
    "当選先が違っても、ボーナス確定からLIVE JUDGEまで同じ画面で進む " + award,
    async ({ page }) => {
      await open(page, { pledge: { left: 1, award } });
      await forceNext(page, "miss");
      await lever(page);
      await press(page);
      await forceNext(page, "miss");
      await page.keyboard.press("Space");
      // The card comes out only after the reverse spin.
      await finishReveal(page);
      const card = page.locator("#awardArt[data-confirmed]");
      await expect(card.locator("strong")).toHaveText("ボーナス確定");
      await expect(card.locator("img")).toHaveAttribute(
        "src",
        /bonus-celebrate\.jpg$/,
      );
      await expect(page.locator("#stage")).toHaveText("ボーナス");
      await expect(page.locator("#count")).toHaveText("");
      await expect(page.locator(".frame")).not.toHaveAttribute("data-reveal");
      await press(page);
      await page.keyboard.press("Space");
      await expect(page.locator("#judgeView")).toHaveAttribute(
        "data-step",
        "ready",
      );
      await expect(page.locator(".spinning")).toHaveCount(0);
      await expect(page.locator("#stage")).toHaveText("LIVE JUDGE");
      await expect(page.locator("#count")).toHaveText("");
    },
  );

test("取りこぼしたときは第3停止で絵を見せ、次のレバーで前兆が始まる", async ({
  page,
}) => {
  await open(page);
  await forceNext(page, "middleCherry");
  await lever(page);
  const from = (await savedGame(page)).positions[0];
  // Between two symbols, five past the cherry and beyond the pull of the reel.
  const elapsed = ((wrap(from - 23) + 0.5) * period) / stopCount;
  await stopReelAt(page, 0, elapsed);
  const omen = page.locator("#pledgeOmen");
  await expect(omen).toBeHidden();
  await press(page, "2");
  await expect(omen).toBeHidden();
  await press(page, "3");
  await expect(omen).toBeVisible();
  await expect(omen).toHaveText("");
  await expect(page.locator(lyric)).toHaveText("よし、ライブしよう！");
  await page.reload();
  await expect(omen).toBeVisible();
  await expect(omen).not.toHaveAttribute("data-enter");
  await readyTakes(page);
  await lever(page);
  await expect(omen).toBeHidden();
  await expect(page.locator("#pledge")).toBeVisible();
  expect(await keys(page)).not.toContain("rainbowCut");
});

test("練習中に引いても、次のレバーまで練習の画面とゲーム数を保つ", async ({
  page,
}) => {
  await open(page);
  await forceNext(page, "practice8");
  await lever(page);
  await press(page);
  await forceNext(page, "middleCherry");
  await lever(page);
  const count = await page.locator("#count").textContent();
  for (const reel of [0, 1, 2]) await aimReel(page, reel);
  await expect(page.locator("#practiceBoard")).toBeVisible();
  await expect(page.locator("#count")).toHaveText(count!);
  await page.reload();
  await expect(page.locator("#count")).toHaveText(count!);
  await lever(page);
  await expect(page.locator("#practiceBoard")).toBeHidden();
  await expect(page.locator("#pledge")).toBeVisible();
});
