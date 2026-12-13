import type { Page } from "@playwright/test";
import { applyPracticeDetails } from "../src/debug/practice.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import { hintColors } from "../src/engine/practice.ts";
import type { GameState, Hint } from "../src/engine/types.ts";
import { toggleAuto } from "./debug.ts";
import { expect, test } from "./fixtures.ts";

const take = "#backdrop > .practice-take";
const rail = "#practiceRail span";
test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.goto("/");
});
async function roll(
  page: Page,
  game: number,
  hint: Hint,
  mode: GameState["moviesMode"] = "all",
) {
  const s = initial();
  s.moviesMode = mode;
  expect(start(s, "practice8", () => 0.98)).toBe(true);
  expect(
    applyPracticeDetails(s, "practice8", {
      game,
      hint,
      songGame: 0,
      prize: "",
      track: "duo",
      previous: [1, 0, 2, 0, 0, 0, 0, 0],
      route: "skip",
    }),
  ).toBe(true);
  for (const i of [2, 0, 1]) expect(stop(s, i)).toBe(true);
  expect(start(s, "miss", () => 0.98)).toBe(true);
  await page.evaluate(
    (saved) =>
      localStorage.setItem(
        "melslot.v1",
        JSON.stringify({ s: saved, sound: false, levels: {} }),
      ),
    s,
  );
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator(".spinning")).toHaveCount(3);
}
async function throughSecond(page: Page) {
  for (const key of "31") {
    await page.keyboard.press(key);
    await expect(page.locator(take)).toHaveCount(0);
    await expect(page.locator("#practiceResult")).toBeHidden();
  }
}
for (const game of [7, 15]) {
  test(
    (game === 7 ? "ドラム" : "ギター") +
      "の第3停止で青は小さな寄り、緑は打点、赤は両手。表示はレールの奥だけ",
    async ({ page }) => {
      let lastScale = 1;
      for (const hint of [1, 2, 3] as const) {
        await roll(page, game, hint);
        // Hold only the short-lived shot; the cabinet, reels and score keep running.
        await page.addStyleTag({
          content:
            ".practice-take,.practice-take *{animation-play-state:paused!important}",
        });
        const board = page.locator("#practiceBoard");
        const box = await board.boundingBox();
        await throughSecond(page);
        await page.keyboard.press("2");
        const shot = page.locator(take);
        const color = hintColors[hint];
        await expect(shot).toHaveAttribute("data-color", color);
        await expect(shot).toHaveAttribute(
          "data-player",
          game === 7 ? "drum" : "guitar",
        );
        await expect(shot).toHaveCSS("pointer-events", "none");
        await expect(shot).toHaveText("");
        await expect(shot.locator(".practice-instrument")).toHaveCount(
          hint > 1 ? 1 : 0,
        );
        await expect(shot.locator(".practice-hand")).toHaveCount(
          hint === 3 ? 1 : 0,
        );
        await expect(shot.locator(".practice-pad")).toHaveCount(
          game === 7 && hint === 2 ? 1 : 0,
        );
        await expect(page.locator("#practiceResult")).toHaveAttribute(
          "data-color",
          color,
        );
        await expect(page.locator(rail).nth(6)).toHaveAttribute(
          "data-color",
          color,
        );
        await expect(page.locator(rail).nth(7)).toHaveAttribute(
          "data-marker",
          game === 7 ? "question" : "session",
        );
        await expect(page.locator("#backdrop")).toHaveCSS("z-index", "-1");
        expect(await board.boundingBox()).toEqual(box);
        const actual = await shot.evaluate((el) => {
          const face = el.querySelector(".practice-face")!;
          const pull = face
            .getAnimations()
            .find(
              (a) =>
                a instanceof CSSAnimation &&
                a.animationName === "practice-push",
            )!;
          const ms = Number(pull.effect!.getComputedTiming().duration);
          pull.currentTime = ms * 0.32;
          const css = getComputedStyle(face);
          const lens = new DOMMatrix(css.transform);
          return {
            image: css.backgroundImage,
            scale: Math.hypot(lens.a, lens.b),
          };
        });
        expect(actual.image).toContain(
          game === 7 ? "/assets/practice.jpg" : "/assets/frets.jpg",
        );
        expect(actual.scale).toBeGreaterThan(lastScale);
        lastScale = actual.scale;
        await page.keyboard.press("Space");
        await expect(shot).toHaveCount(0);
        await expect(page.locator(".spinning")).toHaveCount(3);
        if (game === 7)
          await expect(page.locator("#practiceResult")).toHaveAttribute(
            "data-color",
            "skip",
          );
        else
          await expect(page.locator(rail).nth(7)).toHaveAttribute(
            "data-color",
            "white",
          );
      }
    },
  );
}
test("オートでの第3停止は色と札だけ。手動に戻しても同じマスを再演しない", async ({
  page,
}) => {
  const now = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  await roll(page, 5, 3);
  await throughSecond(page);
  await toggleAuto(page);
  await page.clock.runFor(180);
  await expect(page.locator("main")).toHaveAttribute("data-calm", "");
  await expect(page.locator(rail).nth(4)).toHaveAttribute("data-color", "red");
  await expect(page.locator("#practiceResult")).toHaveAttribute(
    "data-color",
    "red",
  );
  await expect(page.locator(take)).toHaveCount(0);
  await toggleAuto(page);
  await expect(page.locator("main")).not.toHaveAttribute("data-calm", "");
  await expect(page.locator(take)).toHaveCount(0);
});
test("白マス・軽量・演出オフ・動き低減で寄らず、通常は同じ教室に戻り、再読込で演出なし", async ({
  page,
}) => {
  for (const mode of ["white", "major", "off", "reduce", "all"] as const) {
    await page.emulateMedia({
      reducedMotion: mode === "reduce" ? "reduce" : "no-preference",
    });
    await roll(
      page,
      12,
      mode === "white" ? 0 : 3,
      mode === "major" || mode === "off" ? mode : "all",
    );
    await throughSecond(page);
    await page.keyboard.press("2");
    await expect(page.locator(rail).nth(3)).toHaveAttribute(
      "data-color",
      mode === "white" ? "white" : "red",
    );
    const shot = page.locator(take);
    if (mode === "all") {
      await expect(shot).toBeVisible();
      await expect(shot).toHaveCount(0);
      await expect(page.locator("#practiceResult")).toBeVisible();
      await page.reload();
      await expect(page.locator("#practiceResult")).toHaveAttribute(
        "data-color",
        "red",
      );
    }
    await expect(shot).toHaveCount(0);
  }
});
test("次の操作で残像を片付ける。設定や復帰では同じチャンスアップを再生しない", async ({
  page,
}) => {
  for (const next of ["menu", "reload", "lever"] as const) {
    await roll(page, 4, 3);
    for (const key of "231") await page.keyboard.press(key);
    const shot = page.locator(take);
    await expect(shot).toBeVisible();
    if (next === "menu") {
      await page.click("#menu");
      await expect(shot).toHaveCount(0);
      await page.click("#ok");
    } else if (next === "reload") await page.reload();
    else {
      await page.keyboard.press("Space");
      await page.keyboard.press("1");
      await expect(page.locator(".spinning")).toHaveCount(2);
    }
    await expect(shot).toHaveCount(0);
    await expect(page.locator(rail).nth(3)).toHaveAttribute(
      "data-color",
      "red",
    );
  }
});
