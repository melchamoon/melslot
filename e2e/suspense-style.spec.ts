import type { Page } from "@playwright/test";
import { applyPracticeDetails } from "../src/debug/practice.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import { forceDetails } from "./debug.ts";
import { expect, fixQuestionRoll, test } from "./fixtures.ts";

// The backdrop uses transform for its camera pan.
async function zoom(page: Page, selector: string) {
  return page.locator(selector).evaluate((el) => {
    const { scale } = getComputedStyle(el);
    return scale === "none" ? 1 : Number(scale);
  });
}
// The ST still keeps its own lens for each rim color.
async function lens(page: Page, selector: string) {
  return page
    .locator(selector)
    .evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a);
}
async function save(page: Page, s: GameState) {
  await page.evaluate((state) => {
    localStorage.setItem(
      "melslot.v2",
      JSON.stringify({ s: state, sound: false, levels: {} }),
    );
  }, s);
  await page.reload({ waitUntil: "domcontentloaded" });
}

test("課題曲の結果待ちは絵を滑らかに8%寄せて固定し、字幕の後ろで集中線を切り替える", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await fixQuestionRoll(page, 0.98);
  await page.goto("/");
  const s = initial();
  expect(start(s, "practice8", () => 0.98)).toBe(true);
  applyPracticeDetails(s, "practice8", {
    game: 16,
    songGame: 1,
    prize: "",
    track: "duo",
    previous: [1, 0, 0, 0, 2, 0, 0, 0],
  });
  for (const i of [2, 1, 0]) expect(stop(s, i)).toBe(true);
  expect(start(s, "miss", () => 0.98)).toBe(true);
  await save(page, s);
  await expect(page.locator(".spinning")).toHaveCount(3);
  const count = page.locator("#count");
  const lines = page.locator(".focus-lines");
  for (let game = 0; game < 3; game++) {
    if (game) await page.keyboard.press("Space");
    for (const key of "213") {
      await expect(page.locator("#suspense")).toBeHidden();
      expect(await zoom(page, "#backdrop")).toBe(1);
      await page.keyboard.press(key);
    }
  }
  const label = await count.boundingBox();
  await expect(page.locator("#suspense")).toHaveText("最後の一音は…!?");
  await expect(page.locator("#suspense b")).toHaveCSS(
    "-webkit-text-stroke-color",
    "rgb(18, 25, 39)",
  );
  await expect(lines).toBeVisible();
  await expect(lines).toHaveCSS("z-index", "1");
  await expect(count).toHaveCSS("z-index", "2");
  const frames = await lines.evaluate((el) => {
    const motion = el
      .getAnimations()
      .find(
        (animation) =>
          "animationName" in animation &&
          animation.animationName === "focus-lines",
      )!;
    motion.pause();
    const cycle = Number(motion.effect?.getTiming().duration);
    const position = (time: number) => {
      motion.currentTime = time;
      return getComputedStyle(el).backgroundPosition;
    };
    return {
      first: position(0),
      firstLast: position(79),
      next: position(80),
      positions: Array.from({ length: 32 }, (_, i) => position(i * 80 + 1)),
      wrapped: position(cycle),
    };
  });
  expect(frames.firstLast).toBe(frames.first);
  expect(frames.next).not.toBe(frames.first);
  expect(new Set(frames.positions).size).toBe(4);
  expect(
    frames.positions
      .slice(1)
      .every((frame, i) => frame !== frames.positions[i]),
  ).toBe(true);
  expect(frames.positions.at(-1)).not.toBe(frames.first);
  expect(frames.wrapped).toBe(frames.first);
  const approach = await page.locator(".lcd").evaluate((lcd) => {
    const motion = lcd
      .getAnimations()
      .find(
        (animation) =>
          "animationName" in animation &&
          animation.animationName === "question-zoom-in",
      )!;
    const backdrop = lcd.querySelector("#backdrop")!;
    motion.pause();
    return [0, 50, 100, 200, 400].map((ms) => {
      motion.currentTime = ms;
      return Number(getComputedStyle(backdrop).scale);
    });
  });
  expect(approach[0]).toBe(1);
  expect(approach[1]).toBeGreaterThan(approach[0]);
  expect(approach[2]).toBeGreaterThan(approach[1]);
  expect(approach[2]).toBeLessThan(1.08);
  expect(approach.slice(3)).toEqual([1.08, 1.08]);
  await expect(page.locator("#backdrop")).toHaveCSS(
    "animation-play-state",
    "paused",
  );
  expect(await count.boundingBox()).toEqual(label);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator("#suspense")).toBeVisible();
  await expect(lines).toBeVisible();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(lines).toHaveCSS("animation-name", "none");
  await expect(lines).toHaveCSS("background-image", /^url\("data:image\/png/);
  expect(await zoom(page, "#backdrop")).toBe(1.08);
  await page.click("#lowerPanel");
  await expect(page.locator("#suspense")).toBeHidden();
  await expect(lines).toBeHidden();
  expect(await zoom(page, "#backdrop")).toBe(1);
});

const cases = [
  {
    peak: 3,
    total: 4,
    won: false,
    roll: 0.01549,
    hot: true,
    label: "緑枠・外れ・赤字幕",
  },
  {
    peak: 4,
    total: 5,
    won: false,
    roll: 0.0155,
    hot: false,
    label: "赤枠・外れ・白字幕",
  },
  {
    peak: 4,
    total: 5,
    won: true,
    roll: 0.04,
    hot: true,
    label: "赤枠・当選・赤字幕",
  },
  {
    peak: 4,
    total: 5,
    won: true,
    roll: 0.08,
    hot: false,
    label: "赤枠・当選・白字幕",
  },
  {
    peak: 5,
    total: 6,
    won: true,
    roll: 0.04,
    hot: true,
    label: "虹枠・当選・赤字幕",
  },
  {
    peak: 5,
    total: 6,
    won: true,
    roll: 0,
    hot: false,
    guaranteed: true,
    label: "V確定・白字幕",
  },
] as const;

for (const fixture of cases) {
  const { peak, total, won, roll, hot, label } = fixture;
  const guaranteed = "guaranteed" in fixture ? fixture.guaranteed : undefined;
  test(`ST最終Gの字幕と枠、画像の倍率を復元する（${label}）`, async ({
    page,
  }) => {
    const s: GameState = {
      ...initial(),
      mode: "rush",
      phase: "main",
      at: 1,
      games: 84,
      left: 12,
      points: 125,
      track: "guitar",
      hold: {
        total,
        left: 1,
        part: -1,
        story: guaranteed ? "unison" : "answer",
        guaranteed,
        cut: "none",
        peak,
        ...(won ? { right: { floor: "bonus" } } : {}),
      },
    };
    await page.addInitScript(() => {
      Math.random = () => 0.98;
    });
    await fixQuestionRoll(page, roll);
    await page.goto("/");
    await save(page, s);
    await page.keyboard.press("3");
    await page.keyboard.press("Space");
    const still = "#stStory > img.ready";
    const lcd = page.locator(".lcd");
    await expect(
      page.locator("#stStory[data-step=final] > img.ready"),
    ).toBeVisible();
    await expect(lcd).toHaveAttribute("data-st-level", String(peak));
    const push = await page
      .locator("#stStory")
      .evaluate((el) => Number(el.style.getPropertyValue("--st-push") || 1));
    for (const key of "12") await page.keyboard.press(key);
    const question = page.locator("#suspense");
    await expect(question).toBeHidden();
    await page.keyboard.press("3");
    await expect(question).toBeVisible();
    await expect(lcd.locator(".focus-lines")).toBeHidden();
    const lines = await lcd.locator("#stStory").evaluate((el) => {
      const style = getComputedStyle(el, "::after");
      return {
        position: style.zIndex,
        drawn: style.backgroundImage.startsWith("url("),
        duration: style.animationDuration,
      };
    });
    expect(lines).toEqual({ position: "-1", drawn: true, duration: "2.56s" });
    expect(
      await page.evaluate(
        () => JSON.parse(localStorage.getItem("melslot.v2")!).s.verdict.won,
      ),
    ).toBe(won);
    if (guaranteed) await expect(question).toHaveText("最高の一音を、今！");
    const stroke = hot ? "rgb(201, 76, 86)" : "rgb(18, 25, 39)";
    await expect(question.locator("b")).toHaveCSS(
      "-webkit-text-stroke-color",
      stroke,
    );
    await expect.poll(() => lens(page, still)).toBeCloseTo(push * 1.08, 3);
    await expect(page.locator(still)).toHaveCSS(
      "animation-play-state",
      "paused",
    );
    await expect(page.locator(still)).toHaveCSS("transition-property", "none");
    await page.evaluate(() => {
      sessionStorage.setItem("restoring-question", "1");
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(question).toBeVisible();
    await expect(lcd).toHaveAttribute("data-st-level", String(peak));
    await expect(question.locator("b")).toHaveCSS(
      "-webkit-text-stroke-color",
      stroke,
    );
    await expect.poll(() => lens(page, still)).toBeCloseTo(push * 1.08, 3);
    await expect(page.locator(still)).toHaveCSS(
      "animation-play-state",
      "paused",
    );
  });
}

for (const [kind, game, result, roll, hot] of [
  ["cz", "3", "miss", 0.005, true],
  ["cz", "8", "miss", 0.005, false],
  ["high", "3", "now", 0.07, true],
  ["extra", "10", "miss", 0.005, true],
] as const) {
  test(`${kind} ${game}Gの${result}で字幕色を抽選し、復元しても同じ色を出す`, async ({
    page,
  }) => {
    await fixQuestionRoll(page, roll);
    await page.goto("/");
    await forceDetails(page, kind, {
      game,
      result,
      role: "bell",
      freeze: "blue",
    });
    await page.keyboard.press("Space");
    for (const key of "123") await page.keyboard.press(key);
    const question = page.locator("#suspense");
    const stroke = hot ? "rgb(201, 76, 86)" : "rgb(18, 25, 39)";
    await expect(question.locator("b")).toHaveCSS(
      "-webkit-text-stroke-color",
      stroke,
    );
    await page.evaluate(() =>
      sessionStorage.setItem("restoring-question", "1"),
    );
    await page.reload();
    await expect(question).toBeVisible();
    await expect(question.locator("b")).toHaveCSS(
      "-webkit-text-stroke-color",
      stroke,
    );
  });
}

for (const [track, hot] of [
  ["drum", false],
  ["guitar", true],
  ["duo", true],
] as const) {
  test(`${track}の楽曲チャレンジは曲ごとの率で外れの赤字幕を抽選する`, async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Math.random = () => 0.98;
    });
    await fixQuestionRoll(page, 0.005);
    await page.goto("/");
    const s = { ...initial(), cue: { track, left: 1, prize: "" as const } };
    await save(page, s);
    await page.keyboard.press("Space");
    for (const key of "123") await page.keyboard.press(key);
    const question = page.locator("#suspense");
    await expect(question).toHaveText("最後の一音は…!?");
    const stroke = hot ? "rgb(201, 76, 86)" : "rgb(18, 25, 39)";
    await expect(question.locator("b")).toHaveCSS(
      "-webkit-text-stroke-color",
      stroke,
    );
  });
}
