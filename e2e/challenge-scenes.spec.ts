import type { Page } from "@playwright/test";
import { tracks, type Track } from "../src/challenge-scenes.ts";
import { applyPracticeDetails } from "../src/debug/practice.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import type { GameState, Hint } from "../src/engine/types.ts";
import { expect, test } from "./fixtures.ts";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.goto("/");
});

async function load(page: Page, state: GameState) {
  await page.evaluate((s) => {
    localStorage.setItem(
      "melslot.v2",
      JSON.stringify({ s, sound: false, levels: {} }),
    );
  }, state);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator(".spinning")).toHaveCount(3);
}
function song(track: Track, hint?: Hint) {
  const s = initial();
  expect(start(s, "practice8", () => 0.98)).toBe(true);
  expect(
    applyPracticeDetails(s, "practice8", {
      game: hint ? 12 : 16,
      songGame: hint ? 0 : 1,
      prize: "",
      track,
      hint,
      previous: [1, 0, 0, 0, 2, 0, 0, 0],
    }),
  ).toBe(true);
  for (const i of [2, 1, 0]) expect(stop(s, i)).toBe(true);
  expect(start(s, "miss", () => 0.98)).toBe(true);
  return s;
}
async function header(page: Page) {
  await expect(page.locator("#songSteps .active")).toBeVisible();
  const ok = await page.locator(".lcd").evaluate((lcd) => {
    const box = (selector: string) =>
      lcd.querySelector(selector)!.getBoundingClientRect();
    const screen = lcd.getBoundingClientRect();
    const steps = box("#songSteps");
    const voice = box(".lyric");
    const face = box(".lyric [data-speaker]");
    const board = box("#practiceBoard");
    const label = lcd.querySelector<HTMLElement>("#songSteps .active")!;
    return [
      box("#stage").right < steps.left,
      steps.right < box("#count").left,
      steps.bottom < screen.top + screen.height * 0.15,
      label.clientWidth >= label.scrollWidth,
      voice.top > screen.top + screen.height * 0.6,
      face.top > screen.top + screen.height * 0.56,
      Math.max(voice.bottom, face.bottom) < board.top,
      board.height < screen.height * 0.13,
      board.bottom <= screen.bottom,
    ];
  });
  expect(ok).toEqual(Array(9).fill(true));
}
test("各曲は3Gの停止に合わせて寄りと2人の切り返し。履歴は下、曲・現在地・残りGは上1段", async ({
  page,
}) => {
  for (const [i, track] of tracks.entries()) {
    await page.setViewportSize({ width: [320, 390, 430][i], height: 800 });
    await load(page, song(track));
    const frame = page.locator(".challenge-stage");
    await expect(frame.locator("img")).toHaveCount(3);
    await expect(frame).toHaveAttribute("data-cut", track);
    await expect(page.locator("#practiceBoard [role=listitem]")).toHaveCount(
      16,
    );
    await header(page);
    for (let game = 0; game < 3; game++) {
      if (game) await page.keyboard.press("Space");
      for (const [step, key] of ["", "2", "1", "3"].entries()) {
        if (key) await page.keyboard.press(key);
        await expect(frame).toHaveAttribute(
          "data-beat",
          String(game * 4 + step),
        );
        if (game === 0 && step === 2) {
          await expect(frame).toHaveAttribute("data-cut", "split");
          await page.reload();
          await expect(frame).toHaveAttribute("data-cut", "split");
          await header(page);
        }
        if (step === 1 && (game === 2 || (game === 1 && track === "guitar"))) {
          const art = frame.locator("img").first();
          await expect(art).toHaveCSS("filter", "none");
        }
      }
    }
    await expect(page.locator("#suspense")).toHaveText("最後の一音は…!?");
    await expect(frame).toHaveCSS("opacity", "0");
    await expect(page.locator("#failure")).toHaveCount(0);
    await page.keyboard.press("Space");
    await expect(frame).toHaveCSS("opacity", "0");
    await expect(page.locator(".spinning")).toHaveCount(0);
    await expect(page.locator("#failure b")).toHaveText("チャレンジ失敗");
    await page.keyboard.press("Space");
    await expect(frame).toHaveCount(0);
    for (const k of "231") await page.keyboard.press(k);
    await expect(page.locator("#failure")).toBeHidden();
  }
});
test("応答用の画像が遅れても停止可能。次のカットで前の分割を再生しない", async ({
  page,
}) => {
  let resume!: () => void;
  const pending = new Promise<void>((resolve) => {
    resume = resolve;
  });
  await page.route("**/assets/challenge-guitar.jpg", async (route) => {
    await pending;
    await route.continue();
  });
  try {
    await load(page, song("drum"));
    const frame = page.locator(".challenge-stage");
    await expect(frame).toHaveAttribute("data-cut", "drum");
    for (const key of "32") await page.keyboard.press(key);
    await expect(frame).toHaveAttribute("data-beat", "2");
    await expect(frame).toHaveAttribute("data-cut", "drum");
    await page.keyboard.press("1");
    resume();
    await expect(frame.locator("img")).toHaveCount(3);
    await expect(frame).toHaveAttribute("data-beat", "3");
    await expect(frame).toHaveAttribute("data-cut", "drum");
    await page.keyboard.press("Space");
    await expect(frame).toHaveAttribute("data-cut", "split");
  } finally {
    resume();
  }
});
test("動き低減では停止順に関係なく曲の絵だけを保つ", async ({ page }) => {
  await page.emulateMedia({
    reducedMotion: "reduce",
  });
  const s = song("duo");
  await load(page, s);
  const frame = page.locator(".challenge-stage");
  await expect(frame).toHaveAttribute("data-cut", "duo");
  for (const key of "213") {
    await page.keyboard.press(key);
    await expect(frame).toHaveAttribute("data-cut", "duo");
    await expect(frame.locator(".challenge-sparks i")).toHaveCount(0);
    expect(
      await frame.evaluate((el) => el.getAnimations({ subtree: true }).length),
    ).toBe(0);
  }
});
test("練習の色と札は第3停止のみ。発光の着地点は後半の該当マスで、再読込時は再演しない", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  for (const [i, color] of ["blue", "green", "red"].entries()) {
    await load(page, song("duo", ([1, 2, 3] as const)[i]));
    const spark = page.locator(".practice-spark");
    const badge = page.locator("#practiceResult");
    for (const key of "21") {
      await page.keyboard.press(key);
      await expect(spark).toHaveCount(0);
      await expect(badge).toBeHidden();
    }
    await page.keyboard.press("3");
    await expect(badge).toHaveAttribute("data-color", color);
    await expect(spark).toHaveAttribute("data-color", color);
    const offset = await spark.evaluate((node) => {
      for (const animation of node.getAnimations()) animation.finish();
      const lamp = document
        .querySelector("#practiceRail span:nth-child(4)")!
        .getBoundingClientRect();
      const p = node.getBoundingClientRect();
      return Math.hypot(
        p.left + p.width / 2 - lamp.left - lamp.width / 2,
        p.top + p.height / 2 - lamp.top - lamp.height / 2,
      );
    });
    expect(offset).toBeLessThan(2);
    await page.reload();
    await expect(badge).toHaveAttribute("data-color", color);
    await expect(spark).toHaveCount(0);
  }
});
