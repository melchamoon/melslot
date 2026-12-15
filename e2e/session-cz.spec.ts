import type { Page } from "@playwright/test";
import type { GameState } from "../src/engine/types.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import { enterBonus } from "./bonus-entry.ts";
import { createSave, test, expect } from "./fixtures.ts";
import { forceDetails, forceNext } from "./debug.ts";
import { finishReveal } from "./award-controls.ts";
import { listenForBuffers, screenPrint } from "./screen-print.ts";

const guide = ".lcd > .light-guide";
function read(page: Page): Promise<GameState> {
  return page.evaluate(() => JSON.parse(localStorage.getItem("melslot.v2")!).s);
}
// The symbols in the given row of each reel, from the top (0) to the bottom.
// After the lever freeze the old centre sits at the bottom of the outer
// reels and at the top of the middle one.
async function moved(page: Page) {
  const [top, bottom] = await Promise.all([row(page, 0), row(page, 2)]);
  return [bottom[0], top[1], bottom[2]];
}
function row(page: Page, at: number) {
  return page
    .locator(".reel .strip")
    .evaluateAll(
      (strips, n) =>
        strips.map((strip) => strip.children[n].getAttribute("data-symbol")),
      at,
    );
}
async function press(page: Page, keys = "123") {
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
  for (const key of keys) await page.keyboard.press(key);
}
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0.99;
  });
  await page.goto("/");
});

for (const [kind, color] of [
  ["cz", "blue"],
  ["high", "yellow"],
]) {
  test(
    kind +
      "は小役で決めた" +
      color +
      "の逆回転を次のレバーで再生し、外れなら普通の向きに回り直す",
    async ({ page }) => {
      await forceDetails(page, kind, {
        result: "miss",
        game: "5",
        role: "bell",
        freeze: color,
      });
      await page.click("#lowerPanel");
      // The lever that drew the bell shows nothing. Its freeze waits.
      await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
      await press(page);
      expect(await read(page)).toMatchObject({ mode: "cz", czFreeze: color });
      // The menu and a reload keep the freeze for the next lever.
      await page.click("#menu");
      await page.click("#ok");
      await page.reload();
      const frame = page.locator(".frame");
      const now = Date.now();
      await page.clock.install({ time: now });
      await page.clock.pauseAt(now + 60000);
      await page.reload();
      const centre = await row(page, 1);
      await page.click("#lowerPanel");
      await expect(frame).toHaveAttribute("data-reveal", "freeze");
      await expect(frame).toHaveAttribute("data-glow", color);
      await expect(frame).toHaveClass(/flash/);
      // The glass stays dark until a win.
      await expect(page.locator(guide)).toHaveCount(0);
      await expect(page.locator("#reels")).toHaveAttribute("aria-busy", "true");
      // The reels move one cell and stop on a dark drum. They never turn
      // backward.
      await expect(page.locator(".spinning")).toHaveCount(0);
      await expect(page.locator(".reel").first()).toHaveCSS(
        "background-image",
        /linear-gradient\(rgb\(12, 23, 50\)/,
      );
      expect(await read(page)).toMatchObject({
        czFreeze: "",
        spin: { freeze: color, stopped: [] },
      });
      // Stops are ignored while the reels are locked.
      await page.keyboard.press("1");
      expect((await read(page)).spin?.stopped).toEqual([]);
      await page.clock.runFor(200);
      expect(await moved(page)).toEqual(centre);
      // They wait 2.5 s in the freeze color.
      await page.clock.runFor(2499);
      await expect(frame).toHaveAttribute("data-reveal", "freeze");
      expect(await moved(page)).toEqual(centre);
      await expect(page.locator(guide)).toHaveCount(0);
      await page.clock.runFor(1);
      await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
      await expect(page.locator(guide)).toHaveCount(0);
      await expect(page.locator(".spinning")).toHaveCount(3);
      expect(
        await page
          .locator(".reel .strip")
          .evaluateAll((strips) =>
            strips.map((strip) => getComputedStyle(strip).animationDirection),
          ),
      ).toEqual(["normal", "normal", "normal"]);
      await expect(page.locator("#suspense")).toBeHidden();
      await press(page);
      expect(await read(page)).toMatchObject({ mode: "cz", czFreeze: "" });
    },
  );
}

for (const [kind, game, line] of [
  ["cz", "3", "音は重なるか…!?"],
  ["extra", "3", "響き合うか…!?"],
  ["cz", "8", "音は重なるか…!?"],
  ["extra", "10", "響き合うか…!?"],
]) {
  test(
    kind +
      "の" +
      game +
      "Gの当たりと外れは同じ色のフリーズが終わるまで画面も音も同じ",
    async ({ page }, info) => {
      await page.addInitScript(listenForBuffers);
      const now = Date.now();
      await page.clock.install({ time: now });
      await page.clock.pauseAt(now + 60000);
      await page.reload();
      const frame = page.locator(".frame");
      const prints: Record<string, Awaited<ReturnType<typeof screenPrint>>>[] =
        [];
      for (const result of ["miss", "now"]) {
        // The debug entry counts the session on the compared game, which
        // real play never does. A read story keeps that out of the menu.
        await createSave(page);
        await page.evaluate(() => {
          const save = JSON.parse(localStorage.getItem("melslot.v2")!);
          save.s.read = 8;
          localStorage.setItem("melslot.v2", JSON.stringify(save));
        });
        await page.reload();
        await forceDetails(page, kind, {
          result,
          game,
          role: "bell",
          freeze: "red",
        });
        await page.click("#lowerPanel");
        await press(page);
        await expect(page.locator("#suspense")).toHaveText(line);
        const third = await screenPrint(page);
        await page.click("#lowerPanel");
        await expect(frame).toHaveAttribute("data-reveal", "freeze");
        const onset = await screenPrint(page);
        await page.clock.runFor(1300);
        const middle = await screenPrint(page);
        // The freeze thaws 2700 ms after the lever.
        await page.clock.runFor(1399);
        await expect(frame).toHaveAttribute("data-reveal", "freeze");
        const last = await screenPrint(page);
        prints.push({ third, onset, middle, last });
        await page.clock.runFor(12000);
        await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
        await expect(page.locator(".spinning")).toHaveCount(3);
        // After the freeze the air shows the result: a middle miss cools down
        // and a finished session leaves.
        const middleMiss = result === "miss" && game === "3";
        const air = page.locator(".session-air");
        if (middleMiss) await expect(air).not.toHaveAttribute("data-finale");
        else await expect(air).toHaveCount(0);
        await press(page);
        await page.evaluate(() => localStorage.clear());
        await page.reload();
      }
      const [miss, won] = prints;
      for (const moment of ["third", "onset", "middle", "last"]) {
        expect(won[moment].seen, moment).toEqual(miss[moment].seen);
        // WebKit and Firefox may decode a sample late under load and play it
        // in a later print or not at all. Chrome is the reference ear.
        if (info.project.name === "chrome")
          expect(won[moment].heard, moment).toEqual(miss[moment].heard);
      }
    },
  );
}

test("和楽器も小役で決めたフリーズを次のレバーで再生し、問いかけは響き合うか", async ({
  page,
}) => {
  await forceDetails(page, "extra", {
    result: "miss",
    game: "5",
    role: "bell",
    freeze: "green",
  });
  await page.click("#lowerPanel");
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
  await press(page);
  await expect(page.locator("#suspense")).toHaveText("響き合うか…!?");
  expect(await read(page)).toMatchObject({ mode: "extra", czFreeze: "green" });
  await page.reload();
  await expect(page.locator("#suspense")).toHaveText("響き合うか…!?");
  await page.click("#lowerPanel");
  const frame = page.locator(".frame");
  await expect(frame).toHaveAttribute("data-reveal", "freeze");
  await expect(frame).toHaveAttribute("data-glow", "green");
  await expect(page.locator(guide)).toHaveCount(0);
  await expect(page.locator("#suspense")).toBeHidden();
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0, {
    timeout: 9000,
  });
  await expect(page.locator(guide)).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await press(page);
  expect(await read(page)).toMatchObject({ mode: "extra", left: 4 });
});

for (const [kind, game] of [
  ["cz", "1"],
  ["high", "4"],
  ["cz", "8"],
]) {
  test(
    kind +
      "の" +
      game +
      "Gの第3停止で当落を伏せ、次のレバーでプロローグBONUS。追加のCZ消化なし",
    async ({ page }) => {
      await forceDetails(page, kind, {
        result: "now",
        game,
        freeze: "red",
      });
      await page.click("#lowerPanel");
      await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
      await press(page, "21");
      await expect(page.locator(guide)).toHaveCount(0);
      expect(await read(page)).toMatchObject({
        mode: "cz",
        games: 0,
        at: 0,
        left: 9 - Number(game),
        spin: { stopped: [1, 0] },
      });
      await page.reload();
      await press(page, "3");
      const question = page.locator("#suspense");
      await expect(question).toHaveText("音は重なるか…!?");
      await expect(page.locator(guide)).toHaveCount(0);
      await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
      await expect(page.locator(".lcd > video")).toBeHidden();
      await expect(page.locator("#at")).toHaveText("0");
      await expect(page.locator("#signalLamp")).toBeHidden();
      await expect(page.locator("#phrase")).toHaveCount(0);
      const prior = await read(page);
      expect(prior).toMatchObject({
        mode: "bonus",
        bonusType: "opening",
        left: 100,
        games: 1,
        at: 1,
        lastClip: "live",
        verdict: { won: true, kind: "opening", clip: "live" },
        spin: null,
        totalIn: 3,
      });
      const now = Date.now();
      await page.clock.install({ time: now });
      await page.clock.pauseAt(now + 60000);
      await page.reload();
      await expect(page.locator(guide)).toHaveCount(0);
      await expect(question).toBeVisible();
      await expect(page.locator("#stage")).toHaveText(
        kind === "high" ? "超セッション" : "セッション",
      );
      await forceNext(page, "common");
      const centre = await row(page, 1);
      await page.click("#lowerPanel");
      await expect(page.locator("#reels")).toHaveAttribute("aria-busy", "true");
      await expect(question).toBeHidden();
      await expect(page.locator(".frame")).toHaveAttribute("data-glow", "red");
      await expect(page.locator(guide)).toHaveCount(0);
      await expect(page.locator(".frame[data-jackpot]")).toHaveCount(0);
      await expect(page.locator("#awardArt")).toBeHidden();
      // The colored one-cell hold turns back into the line with the rainbow
      // glass after 2.5 s.
      await page.clock.runFor(200);
      expect(await moved(page)).toEqual(centre);
      await expect(page.locator(guide)).toHaveCount(0);
      await page.clock.runFor(2500);
      const frame = page.locator(".frame");
      await expect(frame).toHaveAttribute("data-reveal", "align");
      await expect(page.locator(guide)).toHaveAttribute("data-tone", "rainbow");
      // The bonus reverse spin is longer than the session one.
      for (let step = 0; step < 12; step++) {
        if ((await frame.getAttribute("data-reveal")) === "session") break;
        await page.clock.runFor(250);
      }
      await expect(frame).toHaveAttribute("data-reveal", "session");
      await expect(page.locator(".hit-lit")).toHaveCount(3);
      await finishReveal(page, "paused");
      await expect(question).toBeHidden();
      await expect(page.locator("#awardArt")).toHaveText(/プロローグBONUS/);
      await expect(page.locator("#stage")).toHaveText("プロローグBONUS");
      await expect(page.locator("#count")).toContainText("100 枚");
      await expect(page.locator("#at")).toHaveText("1");
      await press(page);
      await expect(page.locator(guide)).toHaveCount(0);
      expect(await read(page)).toMatchObject({
        mode: "bonus",
        bonusType: "opening",
        at: 1,
        games: 2,
        totalIn: 6,
        left: 85,
        spin: null,
        verdict: null,
      });
    },
  );
}

test("上位CZの和楽器合奏。途中当選も最終G復活も、次のレバーのフリーズから上位ATへ直行", async ({
  page,
}) => {
  const now = Date.now();
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60_000);
  await page.reload();

  const movie = page.locator(".lcd > video");
  const question = page.locator("#suspense");
  const award = page.locator('#awardArt[data-kind="upper"]');
  for (const result of ["now", "revive"]) {
    await forceDetails(
      page,
      "extra",
      result === "now"
        ? { result, game: "4", role: "replay", freeze: "red" }
        : { result },
    );
    await page.click("#lowerPanel");
    await press(page, "31");
    const prior = await read(page);
    expect(prior.mode).toBe("extra");
    expect(prior.left).toBe(result === "now" ? 7 : 1);
    await press(page, "2");
    await expect(question).toHaveText("響き合うか…!?");
    await expect(page.locator(guide)).toHaveCount(0);
    await expect(movie).toBeHidden();
    await expect(award).toBeHidden();
    expect(await read(page)).toMatchObject({
      games: prior.games + 1,
      mode: "rush",
      phase: "main",
      upper: true,
      left: 50,
      lastClip: "live",
      czFreeze: result === "now" ? "red" : "rainbow",
      verdict: { won: true, kind: "upper", clip: "live" },
    });
    if (result === "revive") expect((await read(page)).message).toMatch(/復活/);
    await page.reload();
    await expect(question).toBeVisible();
    await forceNext(page, "miss");
    await page.click("#lowerPanel");
    // The freeze reveals the win before the upper live opens.
    const frame = page.locator(".frame");
    await expect(frame).toHaveAttribute("data-reveal", "freeze");
    await expect(frame).toHaveAttribute(
      "data-glow",
      result === "now" ? "red" : "rainbow",
    );
    await expect(question).toBeHidden();
    await expect(award).toBeHidden();
    await finishReveal(page, "paused");
    await expect(award.locator("b")).toHaveText("ライブRUSH");
    await expect(movie).toBeHidden();
    await expect(page.locator(guide)).toHaveCount(0);
    await expect(page.locator(".spinning")).toHaveCount(3);
    await press(page);
    await expect(award).toBeVisible();
    expect(await read(page)).toMatchObject({
      resultNotice: { won: true, kind: "upper", clip: "live" },
      games: prior.games + 2,
      upper: true,
      left: 49,
      verdict: null,
    });
  }
});

test("BONUSの期待演出からレバーでセッション柄を揃える。演出オフ・視差効果の抑制時はすぐに成功画面", async ({
  page,
}) => {
  await forceNext(page, "judge");
  await page.click("#lowerPanel");
  await press(page);
  await expect(page.locator("#suspense")).toHaveText("つながるか…!?");
  await expect(page.locator(guide)).toHaveCount(0);
  await page.click("#lowerPanel");
  await expect(page.locator(guide + " .guide-burst")).toHaveCount(1);
  await expect(page.locator(guide)).toHaveCount(0);
  await expect(page.locator("#awardArt")).toContainText("ボーナス確定");
  await press(page);
  // Continue from a paying red single, after LIVE JUDGE has decided it.
  const bonus = enterBonus(initial(), "bonus");
  expect(start(bonus, "common", () => 0.99)).toBe(true);
  for (const i of [0, 1, 2]) expect(stop(bonus, i)).toBe(true);
  await page.evaluate((state) => {
    const saved = JSON.parse(localStorage.getItem("melslot.v2") ?? "{}");
    localStorage.setItem(
      "melslot.v2",
      JSON.stringify({ levels: {}, sound: false, ...saved, s: state }),
    );
  }, bonus);
  await page.reload();

  for (const reduced of [false, true]) {
    if (reduced) await page.emulateMedia({ reducedMotion: "reduce" });
    await page.click("#menu");
    await page.selectOption("#moviesMode", reduced ? "all" : "off");
    await page.click("#ok");
    await forceDetails(page, "cz", { result: "now", game: "2" });
    await page.click("#lowerPanel");
    await press(page);
    // Forcing a new contest interrupts the current bonus. Only its
    // payout result may appear before the next accepted lever.
    const result = page.locator("#bonusResult");
    await expect(result).toBeVisible();
    await expect(result).toHaveAttribute(
      "data-kind",
      reduced ? "opening" : "bonus",
    );
    await expect(result).toHaveText(/^\s*TOTAL[0-9,]+枚$/);
    await expect(page.locator("#suspense")).toBeHidden();
    await expect(page.locator("#awardArt")).toBeHidden();
    await page.click("#lowerPanel");
    await expect(result).toBeHidden();
    await expect(page.locator("#awardArt")).toContainText("プロローグBONUS");
    await expect(page.locator(guide)).toHaveCount(0);
    await expect(page.locator(".spinning")).toHaveCount(3);
    await press(page);
  }
});

test("軽量設定でもセッション柄揃いで導光板の白芯と虹を残し、連打しても1Gのまま", async ({
  page,
}) => {
  await page.click("#menu");
  await page.selectOption("#moviesMode", "major");
  await page.click("#ok");
  await forceDetails(page, "cz", { result: "now", game: "2" });
  await page.click("#lowerPanel");
  await press(page);
  await page.click("#lowerPanel");
  const plate = page.locator(guide);
  // A forced win without its own freeze shows the rainbow before the symbols.
  await expect(page.locator(".frame")).toHaveAttribute("data-glow", "rainbow");
  for (const phase of ['[data-reveal="freeze"]', "[data-jackpot]"]) {
    await expect(page.locator(".frame" + phase)).toHaveCount(1, {
      timeout: 4000,
    });
    await expect(plate).toHaveAttribute("data-tone", "rainbow");
    await expect(plate.locator(".guide-core, .guide-prism")).toHaveCount(2);
    await expect(plate.locator(".guide-burst, i")).toHaveCount(0);
  }
  await page.keyboard.press("Space");
  await expect(plate).toHaveCount(1);
  await expect(plate).toHaveCount(0, { timeout: 4000 });
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0, {
    timeout: 4000,
  });
  await expect(page.locator("#stage")).toHaveText("プロローグBONUS");
  await expect(page.locator("#games")).toHaveText("1");
  await expect(page.locator(".spinning")).toHaveCount(3);
});
