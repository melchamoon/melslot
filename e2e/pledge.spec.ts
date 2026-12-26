import type { Page } from "@playwright/test";
import { initial, start, stop } from "../src/engine/game.ts";
import { enterDaily } from "../src/daily-stage.ts";
import type { GameState } from "../src/engine/types.ts";

import { finishReveal, pauseAwardClock } from "./award-controls.ts";
import { openDebug, forceNext } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { savedGame, seedSave } from "./save.ts";
import { observeTakes, readyTakes } from "./takes.ts";

async function open(page: Page, state: Partial<GameState> = {}) {
  await page.setViewportSize({ width: 390, height: 844 });
  await observeTakes(page);
  await seedSave(
    page,
    { s: { ...initial(), since: 50, games: 50, ...state }, sound: true },
    0.98,
  );
  // Firefox's load event also waits for the preloaded award we may be holding.
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await readyTakes(page);
}
async function press(page: Page, keys = "123") {
  for (const key of keys) await page.keyboard.press(key);
}
test("当選レバーから開始し、停止・再読込では進まず最終Gの次のレバーで逆回転と導光板", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const source = AudioBufferSourceNode.prototype;
    source.start = new Proxy(Reflect.get(source, "start"), {
      apply(play, node: AudioBufferSourceNode, args: number[]) {
        if (node.loop && node.loopStart === 0.1)
          document.documentElement.dataset.parodyMusic = "playing";
        return Reflect.apply(play, node, args);
      },
    });
  });
  await open(page, { daily: enterDaily("night") });
  const canvas = page.locator("#parody");
  for (let i = 1; i <= 5; i++) {
    await forceNext(page, i === 1 ? "middleCherry" : "miss");
    await page.keyboard.press("Space");
    await expect(canvas).toHaveAttribute("data-turn", String(i));
    if (i === 2)
      await expect(page.locator("html")).toHaveAttribute(
        "data-parody-music",
        "playing",
      );
    await expect(page.locator(".light-guide,.frame[data-reveal]")).toHaveCount(
      0,
    );
    await press(page, "1");
    if (i === 1) await page.reload();
    await expect(canvas).toHaveAttribute("data-id", "notebook");
    await press(page, "23");
    await expect(canvas).toHaveAttribute("data-turn", String(i));
    expect((await savedGame(page)).parody?.turn).toBe(i);
  }
  await page.reload();
  await expect(canvas).toHaveAttribute("data-turn", "5");
  await page.keyboard.press("Space");
  await expect(page.locator(".frame")).toHaveAttribute("data-reveal", "align");
  await expect(page.locator(".light-guide")).toBeVisible();
  await expect(canvas).toBeVisible();
  await expect(canvas).toHaveAttribute("data-outgoing", "");
  await expect(canvas).toHaveCSS("z-index", "4");
  await finishReveal(page);
  await expect(canvas).toHaveCount(0);
  await expect(page.locator("#awardArt")).toContainText("ボーナス確定");
});
test("確定絵が逆回転に間に合わなくても、最終カットから通常背景に戻らない", async ({
  page,
}) => {
  const s = initial(enterDaily("night"));
  for (let i = 0; i < 5; i++) {
    start(s, i ? "miss" : "middleCherry", () => 0.98);
    for (const reel of [0, 1, 2]) stop(s, reel);
  }
  await pauseAwardClock(page);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/assets/bonus-celebrate.jpg", async (route) => {
    await gate;
    await route.continue();
  });
  const card = page.locator("#awardArt[data-confirmed]");
  try {
    await open(page, s);
    await expect(page.locator("#parody")).toHaveAttribute("data-turn", "5");
    await page.keyboard.press("Space");
    await finishReveal(page, "paused");
    await expect(card).toContainText("ボーナス確定");
    await expect(card.locator("> img")).toHaveCount(0);
    await expect(card.locator("> canvas[data-turn='5']")).toBeVisible();
    await expect(card).not.toHaveCSS("background-image", /url\(/);
  } finally {
    release();
  }
  await expect(card.locator("> img")).toHaveAttribute(
    "src",
    /bonus-celebrate\.jpg$/,
  );
  await press(page);
  await page.keyboard.press("Space");
  await expect(page.locator("#awardArt > canvas[data-turn]")).toHaveCount(0);
});
test("デバッグで選んだ甘党神拳を再生", async ({ page }) => {
  await open(page);
  await openDebug(page, "parody");
  await expect(page.locator("[data-parody]")).toHaveCount(16);
  await page.click('[data-parody="shinken"]');
  await page.click("#lowerPanel");
  await expect(page.locator("#parody")).toHaveAttribute("data-id", "shinken", {
    timeout: 12000,
  });
  const canvas = page.locator("#parody");
  for (let turn = 1; turn <= 10; turn++) {
    if (turn !== 1) await page.click("#lowerPanel");
    await expect(page.locator(".spinning")).toHaveCount(3);
    await expect(canvas).toHaveAttribute("data-turn", String(turn));
    await press(page);
    await expect(page.locator(".spinning")).toHaveCount(0);
    await expect(canvas).toHaveAttribute("data-turn", String(turn));
  }
  await page.click("#lowerPanel");
  await expect(page.locator(".light-guide")).toBeVisible();
  await expect(canvas).toBeVisible();
  await expect(canvas).toHaveAttribute("data-outgoing", "");
  await expect(canvas).toHaveCSS("z-index", "4");
  await finishReveal(page);
  await expect(page.locator("#awardArt")).toContainText("ボーナス確定");
  await expect(page.locator("#stStory")).toBeHidden();
  await press(page);
  await expect(page.locator(".spinning")).toHaveCount(0);
  await page.click("#lowerPanel");
  await expect(page.locator("#judgeView")).toHaveAttribute(
    "data-step",
    "ready",
  );
});

for (const award of ["judge", "legend"] as const)
  test(
    "当選先が違っても、ボーナス確定からLIVE JUDGEまで同じ画面で進む " + award,
    async ({ page }) => {
      await open(page, { pledge: { left: 1, award } });
      await forceNext(page, "miss");
      await page.keyboard.press("Space");
      await expect(page.locator(".spinning")).toHaveCount(3);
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

test("パロディ選択後はレバーを待ち、回転後も停止操作を待つ", async ({
  page,
}) => {
  await page.clock.install();
  await open(page);
  await openDebug(page, "parody");
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
  await page.click('[data-parody="notebook"]');
  await page.clock.runFor(3500);
  await expect(page.locator(".spinning")).toHaveCount(0);
  await expect(page.locator("#parody")).toHaveCount(0);
  await page.keyboard.press("Space");
  await expect(page.locator(".spinning")).toHaveCount(3);
  await page.clock.runFor(1500);
  await expect(page.locator(".spinning")).toHaveCount(3, { timeout: 1000 });
  await expect(page.locator("#parody")).toHaveAttribute("data-turn", "1");
  await page.keyboard.press("1");
  await expect(page.locator(".spinning")).toHaveCount(2);
});

test("狂戦士の決済の1G目は通常の会話枠で第3停止にナギが答える", async ({
  page,
}) => {
  await open(page, { daily: enterDaily("records") });
  await forceNext(page, "middleCherry");
  await page.keyboard.press("Space");
  const line = page.locator(".lcd > .lyric");
  await expect(page.locator("#parody")).toHaveAttribute("data-id", "cardduel");
  await expect(line).toHaveCSS("z-index", "21");
  await expect(line.locator('[data-speaker="M"]')).toBeVisible();
  await press(page, "12");
  await page.reload();
  await expect(line).toHaveText("この子、欲しい〜！");
  await press(page, "3");
  await expect(line.locator('[data-speaker="N"]')).toBeVisible();
  await expect(line).toHaveText("もう財布からっぽじゃない");
  await page.reload();
  await expect(line).toHaveText("もう財布からっぽじゃない");
  await page.keyboard.press("Space");
  await expect(page.locator("#parody")).toHaveAttribute("data-turn", "2");
  await expect(line).toBeEmpty();
});
