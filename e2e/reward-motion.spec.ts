import type { Page } from "@playwright/test";
import { initial, start, stop } from "../src/engine/game.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import { enterBonus, payingBonus } from "./bonus-entry.ts";
import { forceNext } from "./debug.ts";
import { expect, test } from "./fixtures.ts";

function settle(s: GameState, flag: Flag, rate = 0.5) {
  expect(start(s, flag, () => rate)).toBe(true);
  for (const reel of s.spin!.nav ?? [0, 1, 2]) expect(stop(s, reel)).toBe(true);
}

async function restore(page: Page, state: GameState) {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript((s) => {
    if (!localStorage.getItem("melslot.v2")) {
      localStorage.setItem(
        "melslot.v2",
        JSON.stringify({ s, sound: false, levels: {} }),
      );
    }
  }, state);
  const now = Date.UTC(2026, 4, 18);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 30000);
  await page.goto("/");
}

async function stopAll(page: Page, s: GameState) {
  await expect(page.locator(".reel.spinning")).toHaveCount(3);
  for (const reel of s.spin!.nav ?? [0, 1, 2])
    await page.keyboard.press(String(reel + 1));
}

function finalSpin() {
  const s = initial();
  enterBonus(s, "bonus");
  s.left = 15;
  settle(s, "strong", 0.999);
  expect(start(s, "bell", () => 0.5)).toBe(true);
  return s;
}

test("開幕の幕は最初の停止で畳み、最後の停止で帯と照明を消す", async ({
  page,
}) => {
  const s = initial();
  // The card opens on the first lever after blue's amount round.
  payingBonus(s, "blue");
  await restore(page, s);
  await forceNext(page, "bell");
  await page.keyboard.press("Space");
  const card = page.locator("#bonusStart");
  await expect(card).toContainText("BONUS START");
  await expect(card.locator(".opening-flood")).toHaveCount(2);
  await expect(page.locator("#bonusOrder [data-nav]")).toHaveCount(3);
  const reel = await page
    .locator("#bonusOrder > .next")
    .evaluate((el) => Array.from(el.parentElement!.children).indexOf(el));
  await page.keyboard.press(String(reel + 1));
  await expect(card).toHaveAttribute("data-folded", "");
  await expect(card).toHaveAttribute("data-reel", String(reel));
  await expect(page.locator("#bonusOrder [data-nav]")).toHaveCount(2);
  // Finish only transitions on the lettering to inspect the folded strip.
  const fraction = await card.locator("strong").evaluate((word) => {
    getComputedStyle(word).getPropertyValue("translate");
    for (const effect of word.getAnimations()) effect.finish();
    const lcd = word.closest(".lcd")!.getBoundingClientRect();
    return (word.getBoundingClientRect().bottom - lcd.top) / lcd.height;
  });
  expect(fraction).toBeLessThan(0.34);
  await page.keyboard.press("Space");
  await page.keyboard.press("Space");
  await expect(card).toHaveCount(0);
  await expect(page.locator("#points b")).toBeVisible();
});

for (const [points, flag, rate, total, level, marks] of [
  [95, "bell", 0.5, 100, "small", ["0"]],
  [90, "strong", 0.999, 390, "large", ["0", "1", "2"]],
  [995, "bell", 0.91, 1000, "full", ["9"]],
] as const) {
  test(
    "加算分は一瞬止まって数値欄へ吸い込まれ、新着ギフトだけが光る " + level,
    async ({ page }) => {
      const s = initial();
      enterBonus(s, "bonus");
      settle(s, "miss");
      s.points = points;
      expect(start(s, flag, () => rate)).toBe(true);
      if (level === "large") {
        s.spin!.points!.gifts[1].reward = { kind: "lamp", part: 0, level: 2 };
      }
      await restore(page, s);
      if (level === "large") {
        // Freeze the opening before it starts so slow browsers can inspect
        // the wrapped gifts before advancing the animations explicitly.
        await page.addStyleTag({
          content: `
            #gifts [data-arrived] span,
            #gifts [data-arrived] .gift-empty::before {
              animation-play-state: paused !important;
            }
          `,
        });
      }
      const meter = page.locator("#points b");
      const anchor = await meter.boundingBox();
      await stopAll(page, s);
      await expect(meter).toHaveText(
        total === 1000 ? "MAX" : total + "/1000 pt",
      );
      if (level === "full") {
        await expect(meter).toHaveCSS("animation-name", "none");
        await expect(meter).not.toHaveCSS("text-shadow", "none");
      }
      await expect(page.locator("#pointGain[data-flight]")).toHaveText(
        "+" + (total - points),
      );
      await expect(page.locator("#points")).toHaveAttribute(
        "data-pulse",
        level,
      );
      const [origin, held, midway, landing, absorbed] = await page
        .locator("#pointGain")
        .evaluate((el) => {
          const flight = el
            .getAnimations()
            .find(
              (animation) =>
                animation instanceof CSSAnimation &&
                animation.animationName === "point-flight",
            )!;
          flight.pause();
          return [0, 299, 375, 450, 500].map((time) => {
            flight.currentTime = time;
            const { right, bottom } = el.getBoundingClientRect();
            return { right, bottom, opacity: getComputedStyle(el).opacity };
          });
        });
      expect(origin.opacity).toBe("1");
      expect(held).toEqual(origin);
      expect(landing.right).toBeCloseTo(anchor!.x + anchor!.width / 2, 0);
      expect(landing.bottom).toBeCloseTo(anchor!.y + anchor!.height / 2, 0);
      expect(absorbed.opacity).toBe("0");
      const progress =
        (midway.bottom - origin.bottom) / (landing.bottom - origin.bottom);
      expect(progress).toBeGreaterThan(0);
      expect(progress).toBeLessThan(1);
      expect(midway.right).toBeCloseTo(
        origin.right + (landing.right - origin.right) * progress,
        0,
      );
      expect(
        await meter.evaluate(
          (el) => getComputedStyle(el, "::after").animationDelay,
        ),
      ).toBe("0.45s");
      const lit = await page
        .locator("#gifts i")
        .evaluateAll((nodes) =>
          nodes.flatMap((el, i) =>
            el.hasAttribute("data-arrived") ? [String(i)] : [],
          ),
        );
      expect(lit).toEqual(marks);
      if (level === "large") {
        const gifts = page.locator("#gifts [data-arrived]");
        await expect(gifts).toHaveText(["", "", ""]);
        const wrapped = gifts.locator(".gift-wrapped");
        const empties = gifts.locator(".gift-empty");
        const prize = gifts.locator(".gift-reward");
        await expect(wrapped.filter({ visible: true })).toHaveCount(3);
        await expect(empties.filter({ visible: true })).toHaveCount(0);
        await expect(prize).toBeHidden();
        await gifts.evaluateAll((nodes) => {
          for (const node of nodes) {
            for (const animation of node.getAnimations({ subtree: true }))
              animation.finish();
          }
        });
        await expect(wrapped.filter({ visible: true })).toHaveCount(0);
        await expect(empties.filter({ visible: true })).toHaveCount(2);
        await expect(prize).toBeVisible();
        await expect(prize).toHaveAttribute(
          "aria-label",
          "200ポイントのギフト リプレイ V",
        );
        await expect(prize.locator("img")).toHaveAttribute(
          "src",
          /replay\.svg$/,
        );
        await expect(prize.locator("svg.letter-mark")).toBeVisible();
      }
      if (level === "full") {
        const prize = page.locator('#gifts .gift-reward[data-icon="max"]');
        // The opening runs on real time, not page.clock. Settle it here as
        // the large case does instead of racing a slow browser's frames.
        await page.locator("#gifts [data-arrived]").evaluate((node) => {
          for (const animation of node.getAnimations({ subtree: true }))
            animation.finish();
        });
        await expect(prize).toBeVisible();
        const icon = (await prize.boundingBox())!;
        expect(icon.y).toBeGreaterThanOrEqual(anchor!.y + anchor!.height);
      }
      expect(await meter.boundingBox()).toEqual(anchor);
      await page.keyboard.press("Space");
      await expect(page.locator(".reel.spinning")).toHaveCount(3);
      await expect(
        page.locator("#pointGain,#points[data-pulse],#gifts [data-arrived]"),
      ).toHaveCount(0);
      if (level === "large") {
        await page.reload();
        await expect(page.locator("#gifts .gift-reward img")).toHaveAttribute(
          "src",
          /replay\.svg$/,
        );
        await expect(page.locator("#gifts .gift-wrapped:visible")).toHaveCount(
          0,
        );
      }
    },
  );
}

test("払出額は最初から精算と同じ。桁は順に着地し、読込では動かさない", async ({
  page,
}) => {
  const s = finalSpin();
  await restore(page, s);
  await stopAll(page, s);
  const result = page.locator("#bonusResult");
  await expect(result).toBeHidden();
  await page.keyboard.press("b");
  const paid = result.locator("[data-paid]");
  const digits = paid.locator("[data-digit]");
  await expect(result).toHaveAttribute("data-arrival", "");
  await expect(paid).toHaveText("16");
  await expect(digits).toHaveText(["1", "6"]);
  await expect(page.locator("#gifts")).toBeHidden();
  await expect(digits.first()).toHaveCSS("animation-name", "result-digit");
  const sequence = await digits.evaluateAll((nodes) =>
    nodes.map((n) => parseFloat(getComputedStyle(n).animationDelay)),
  );
  expect(sequence[1]).toBeGreaterThan(sequence[0]);
  await page.reload();
  await expect(result).toBeVisible();
  await expect(paid).toHaveText("16");
  await expect(digits.first()).toHaveCSS("animation-name", "none");
  await expect(page.locator("#pointGain")).toHaveCount(0);
});

test("最終停止の空箱をゲージ上に表示し、再読込ではリザルトから再開", async ({
  page,
}) => {
  const s = initial();
  enterBonus(s, "bonus");
  settle(s, "miss");
  Object.assign(s, { points: 95, left: 15 });
  expect(start(s, "bell", () => 0.5)).toBe(true);
  await restore(page, s);
  await stopAll(page, s);
  const miss = page.locator("#gifts [data-arrived] .gift-empty");
  await expect(miss).toBeVisible();
  await expect(miss).toHaveText("");
  expect(
    await miss.evaluate(
      (node) => getComputedStyle(node, "::before").animationName,
    ),
  ).toBe("gift-lid");
  await expect(page.locator("#bonusResult")).toBeHidden();
  await page.reload();
  await expect(page.locator("#bonusResult")).toBeHidden();
  await page.keyboard.press("b");
  await expect(page.locator("#bonusResult")).toBeVisible();
  await expect(page.locator("#gifts")).toBeHidden();
});
