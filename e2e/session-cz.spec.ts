import type { Page } from "@playwright/test";
import type { GameState } from "../src/engine/types.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import { enterBonus } from "./bonus-entry.ts";
import { test, expect, pullLever } from "./fixtures.ts";
import { forceDetails, forceNext } from "./debug.ts";
import { finishReveal } from "./award-controls.ts";
const guide = ".lcd > .light-guide";
function read(page: Page): Promise<GameState> {
  return page.evaluate(
    () => JSON.parse(window.testSave.getItem("melslot.v3")!).s,
  );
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

for (const [step, timing] of [
  "lever",
  "first",
  "second",
  "third",
  "delay",
].entries()) {
  test("SESSIONランプ " + timing, async ({ page }) => {
    await forceDetails(page, "high", {
      result: "now",
      game: "4",
      role: "bell",
      timing,
    });
    const lamp = page.locator("#sessionLamp");
    await pullLever(page);
    for (let i = 0; i <= 3; i++) {
      if (i) await press(page, String(i));
      await expect(lamp).toHaveAttribute(
        "data-state",
        i >= step ? "on" : "off",
      );
    }
    await expect(lamp).toHaveAttribute("data-state", "on");
    await page.keyboard.press("b");
    await page.reload();
    await expect(lamp).toHaveAttribute("data-state", "on");
    await forceNext(page, "bell");
    await pullLever(page);
    await expect(page.locator(".bar-cut")).toContainText("BARを狙え");
    const still = page.locator(".bar-cut img");
    const held = await read(page);
    for (const key of "3112") {
      await press(page, key);
      expect((await read(page)).spin).toEqual(held.spin);
      if (key !== "2") {
        await expect(still).toHaveAttribute("src", /session-win\.jpg$/);
        await expect(still).toHaveCSS("transform", "none");
        await page.reload();
      }
    }
    await expect(page.locator(".frame[data-bar-flash]")).toHaveCount(1);
    await expect(lamp).toHaveAttribute("data-state", "on");
    expect(await row(page, 1)).toEqual(["5", "5", "5"]);
    await expect(page.locator(guide)).toHaveCount(0);
    await expect(page.locator("#awardArt .bar-gold i")).toHaveCount(40);
    await expect(page.locator("#awardArt b")).toBeEmpty();
    await expect(page.locator("#awardArt")).toHaveText("ボーナス確定");
    await page.reload();
    await expect(page.locator(".bar-gold")).toHaveCount(0);
    await expect(page.locator(guide)).toHaveCount(0);
    await expect(lamp).toHaveAttribute("data-state", "off");
    expect(await read(page)).toMatchObject({
      games: 1,
      totalIn: 6,
      spin: held.spin,
      left: 100,
    });
    await press(page);
    expect(await read(page)).toMatchObject({
      games: 2,
      totalIn: 6,
      spin: null,
      left: 85,
    });
  });
}
for (const kind of ["cz", "high", "extra"]) {
  test(kind + " 最終Gの失敗は次のレバーで告知", async ({ page }) => {
    await forceDetails(page, kind, { result: "fail", role: "miss" });
    await pullLever(page);
    await press(page);
    await expect(page.locator("#sessionLamp")).toHaveAttribute(
      "data-state",
      "off",
    );
    await pullLever(page);
    await expect(page.locator("#failure")).toHaveAttribute("data-kind", kind);
    await press(page);
  });
}
for (const result of ["now", "revive", "auto"]) {
  test("和楽器 BAR " + result, async ({ page }) => {
    await forceDetails(
      page,
      "extra",
      result === "auto" ? { result, role: "middleCherry" } : { result },
    );
    await pullLever(page);
    await press(page);
    if (result === "revive")
      await expect(page.locator("#sessionLamp")).toHaveAttribute(
        "data-state",
        "off",
      );
    await pullLever(page);
    await expect(page.locator("#sessionLamp")).toHaveAttribute(
      "data-state",
      "on",
    );
    await finishReveal(page);
    await expect(page.locator("#awardArt")).toContainText(
      result === "auto"
        ? "DUAL DRIVE"
        : result === "revive"
          ? "復活"
          : "上位ライブRUSH",
    );
    await press(page);
    expect((await read(page)).left).toBe(result === "auto" ? 7 : 50);
  });
}
test("BONUSの期待演出からレバーでセッション柄を揃える", async ({ page }) => {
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
    const saved = JSON.parse(window.testSave.getItem("melslot.v3") ?? "{}");
    window.testSave.setItem(
      "melslot.v3",
      JSON.stringify({ levels: {}, sound: false, ...saved, s: state }),
    );
  }, bonus);
  await page.reload();

  for (const reduced of [false, true]) {
    await forceDetails(page, "cz", { result: "now", game: "2" });
    await page.click("#lowerPanel");
    await press(page);
    // Forcing a new contest interrupts the current bonus. Only its
    // payout result may appear before the next accepted lever.
    const result = page.locator("#bonusResult");
    await page.keyboard.press("b");
    await expect(result).toBeVisible();
    await expect(result).toHaveAttribute(
      "data-kind",
      reduced ? "opening" : "bonus",
    );
    await expect(result).toHaveText(/^\s*TOTAL[0-9,]+枚$/);
    await expect(page.locator("#suspense")).toBeHidden();
    await expect(page.locator("#awardArt")).toBeHidden();
    await page.click("#lowerPanel");
    await finishReveal(page);
    await expect(result).toBeHidden();
    await expect(page.locator("#awardArt")).toHaveText("ボーナス確定");
    await expect(page.locator(".spinning")).toHaveCount(3);
    await press(page);
  }
});

test("突入画に説明を重ねず、リール左下のロゴは非当選なら消灯したまま", async ({
  page,
}) => {
  const lamp = page.locator("#sessionLamp");
  const frame = () => lamp.evaluate((el) => getComputedStyle(el).filter);
  const dark = await frame();
  await forceNext(page, "cz");
  await pullLever(page);
  await press(page);
  await forceNext(page, "miss");
  await pullLever(page);
  await expect(page.locator(guide)).toHaveAttribute("data-tone", "cyan");
  await expect(lamp).toHaveAttribute("data-state", "off");
  await finishReveal(page);
  await expect(page.locator("#awardArt")).not.toContainText("ランプ");
  await expect(page.locator(".bay > img#sessionLamp")).toBeVisible();
  await expect(lamp).toHaveCSS("box-shadow", "none");
  expect(await frame()).toBe(dark);
  await press(page);
  await expect(lamp).toHaveAttribute("data-state", "off");
  expect(await frame()).toBe(dark);
});
test("BAR停止は次の中段まで等速で正回転する", async ({ page }) => {
  await forceDetails(page, "cz", { result: "now", role: "miss" });
  await pullLever(page);
  await press(page);
  await pullLever(page);
  const speeds = await page.locator(".reel").evaluateAll((reels) =>
    reels.map((reel, i) => {
      const strip = reel.firstElementChild!;
      const spin = strip.getAnimations()[0];
      spin.pause();
      const period = Number(spin.effect!.getTiming().duration);
      const cells = strip.children.length - 4;
      const bar = [...strip.children].findIndex(
        (e) =>
          e.getAttribute("data-symbol") === "5" &&
          e !== strip.firstElementChild,
      );
      const travel = [0.5, 9.25, 19.75][i];
      spin.currentTime = (2 - (bar - 1 + travel) / cells) * period;
      if (!(reel instanceof HTMLElement)) throw Error("Missing reel");
      reel.click();
      const landed = reel.firstElementChild!;
      const move = landed.getAnimations().find((a) => a.id === "reel-landing")!;
      move.pause();
      const duration = Number(move.effect!.getTiming().duration);
      const top = (part: number) => {
        move.currentTime = duration * part;
        return landed.getBoundingClientRect().top;
      };
      const initialTop = top(0),
        mid = top(0.5),
        end = top(1);
      move.finish();
      return {
        duration,
        expected: (travel * period) / cells,
        first: mid - initialTop,
        second: end - mid,
      };
    }),
  );
  for (const s of speeds) {
    expect(s.duration).toBeCloseTo(s.expected, 2);
    expect(s.first).toBeGreaterThan(0);
    expect(s.second).toBeCloseTo(s.first, 1);
  }
  await expect(page.locator(".frame[data-bar-flash]")).toHaveCount(1);
});
