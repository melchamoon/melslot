import { addSaveInitScript } from "./save-script.ts";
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
  await addSaveInitScript(
    page,
    (s) => {
      if (!localStorage.getItem("melslot.v3")) {
        window.testSave.setItem(
          "melslot.v3",
          JSON.stringify({ s, sound: false, levels: {} }),
        );
      }
    },
    state,
  );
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

for (const [points, flag, rate, total, level, tones] of [
  [95, "bell", 0.5, 100, "small", ["white"]],
  [90, "strong", 0.999, 390, "large", ["white", "red", "white"]],
  [995, "bell", 0.91, 1000, "full", ["max"]],
] as const) {
  test(
    "加算分は一瞬止まって数値欄へ吸い込まれ、当たりの箱からアイコンが飛ぶ " +
      level,
    async ({ page }) => {
      const s = initial();
      enterBonus(s, "bonus");
      settle(s, "miss");
      s.points = points;
      if (level === "large") s.skills[0] = 1;
      expect(start(s, flag, () => rate)).toBe(true);
      if (level === "large") {
        s.spin!.points!.gifts[1].reward = { kind: "lamp", part: 0, level: 1 };
      }
      await restore(page, s);
      const meter = page.locator("#points b");
      const anchor = await meter.boundingBox();
      await stopAll(page, s);
      if (level === "large") {
        const award = page.locator("#pointGain[data-center]");
        await expect(award).toHaveText("+300");
        await expect(meter).toHaveText("90/100");
        const centers = await award.evaluate((node) => {
          const flight = node
            .getAnimations()
            .find(
              (a) =>
                a instanceof CSSAnimation &&
                a.animationName === "point-deliver",
            )!;
          flight.pause();
          return [0, 500, 720].map((time) => {
            flight.currentTime = time;
            const box = node.getBoundingClientRect();
            return [box.x + box.width / 2, box.y + box.height / 2];
          });
        });
        const lcd = (await page.locator(".lcd").boundingBox())!;
        expect(centers[0][0]).toBeCloseTo(lcd.x + lcd.width / 2, 0);
        expect(centers[0][1]).toBeCloseTo(lcd.y + lcd.height / 2, 0);
        expect(centers[1][0]).toBeCloseTo(centers[0][0], 1);
        expect(centers[1][1]).toBeCloseTo(centers[0][1], 1);
        expect(centers[2][0]).toBeCloseTo(anchor!.x + anchor!.width / 2, 0);
        expect(centers[2][1]).toBeCloseTo(anchor!.y + anchor!.height / 2, 0);
        await page.clock.runFor(719);
        await expect(meter).toHaveText("90/100");
        await page.clock.runFor(1);
        await expect(award).toHaveCount(0);
      } else {
        await expect(page.locator("#pointGain[data-flight]")).toHaveText(
          "+" + (total - points),
        );
        await expect(page.locator("#pointGain")).toHaveAttribute(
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
        await page.clock.runFor(499);
        await expect(meter).toHaveText(`${points % 100}/100`);
        await page.clock.runFor(1);
      }
      await expect(meter).toHaveText(total === 1000 ? "MAX" : "100/100");
      await expect(meter).toHaveCSS("animation-name", "none");
      expect(
        await meter.evaluate((el) => getComputedStyle(el, "::after").content),
      ).toBe("none");
      if (level === "full") {
        await expect(meter).not.toHaveCSS("text-shadow", "none");
      }
      const reveal = page.locator("#giftReveal");
      await expect(reveal.locator(".chest")).toHaveCount(tones.length);
      expect(
        await reveal
          .locator("[data-tone]")
          .evaluateAll((nodes) =>
            nodes.map((el) => el.getAttribute("data-tone")),
          ),
      ).toEqual(tones);
      await expect(reveal.locator(".lid").first()).toHaveCSS(
        "animation-name",
        "gift-lid",
      );
      const pause = await reveal
        .locator(".chest")
        .first()
        .evaluate((box) => {
          const zoom = box.getAnimations()[0].effect!.getComputedTiming();
          const lid = box
            .querySelector(".lid")!
            .getAnimations()[0]
            .effect!.getComputedTiming();
          return Number(lid.delay) - Number(zoom.endTime);
        });
      expect(pause).toBeCloseTo(330);
      if (level === "large") {
        const replay = page.locator('#skills [data-part="0"]');
        await expect(replay).toHaveAttribute("data-level", "1");
        const icon = reveal.locator(".gift-icon");
        await expect(icon).toHaveAttribute("aria-label", "リプレイ Lv.2");
        await expect(icon.locator(".gift-shield")).toHaveCount(1);
        await expect(reveal.locator(".gift-smoke")).toHaveCount(2);
        await page.clock.runFor(360);
        const [peak, mid, seated, end] = await icon.evaluate((el) => {
          const animation = el.getAnimations()[0];
          animation.pause();
          const { delay = 0, duration } = animation.effect!.getTiming();
          return [0.38, 0.68, 0.88, 1].map((fraction) => {
            animation.currentTime = delay + Number(duration) * fraction;
            const box = el.getBoundingClientRect();
            return {
              x: box.x + box.width / 2,
              y: box.y + box.height / 2,
              width: box.width,
              opacity: getComputedStyle(el).opacity,
            };
          });
        });
        const dest = (await replay.boundingBox())!;
        expect(end.x).toBeCloseTo(dest.x + dest.width / 2, 0);
        expect(end.y).toBeCloseTo(dest.y + dest.height / 2, 0);
        expect(seated.x).toBeCloseTo(end.x, 1);
        expect(seated.y).toBeCloseTo(end.y, 1);
        expect(seated.width).toBeCloseTo(dest.width, 0);
        expect(seated.opacity).toBe("1");
        expect(end.opacity).toBe("1");
        expect(mid.width).toBeLessThan(peak.width);
        expect(mid.width).toBeGreaterThan(dest.width);
        expect(end.width).toBeLessThan(dest.width / 3);
        const across = (mid.x - peak.x) / (end.x - peak.x);
        const down = (mid.y - peak.y) / (end.y - peak.y);
        expect(down).toBeGreaterThan(0);
        expect(across).toBeGreaterThan(down + 0.15);
        expect(across).toBeLessThan(1);
        await page.clock.runFor(1369);
        await expect(replay).toHaveAttribute("data-level", "1");
        await page.clock.runFor(1);
        await expect(replay).toHaveAttribute("data-level", "2");
        await expect(reveal.locator(".gift-icon img")).toHaveAttribute(
          "src",
          /replay\.svg$/,
        );
      }
      if (level === "full")
        await expect(reveal.locator(".gift-icon")).toHaveText("MAX");
      if (level === "small") {
        await expect(reveal.locator(".gift-icon")).toHaveCount(0);
        await page.clock.runFor(2500);
        await expect(reveal).toHaveCount(0);
        await expect(meter).toHaveText("0/100");
        await expect(page.locator("#gifts")).toHaveAttribute(
          "data-tone",
          "red",
        );
      }
      if (level === "large") {
        await page.clock.runFor(2500);
        await expect(page.locator('#skills [data-part="0"]')).toHaveAttribute(
          "data-level",
          "2",
        );
      }
      expect(await meter.boundingBox()).toEqual(anchor);
      await page.keyboard.press("Space");
      await expect(page.locator(".reel.spinning")).toHaveCount(3);
      await expect(
        page.locator("#pointGain,#points[data-arrived],#giftReveal"),
      ).toHaveCount(0);
      if (level === "large") {
        await page.reload();
        await expect(page.locator("#giftReveal")).toHaveCount(0);
        await expect(page.locator('#skills [data-part="0"]')).toHaveAttribute(
          "data-level",
          "2",
        );
        await expect(meter).toHaveText("90/100");
        await expect(page.locator("#gifts .chest")).toHaveCount(1);
      }
    },
  );
}

test("超加速中も次の宝箱だけを表示し、上位の特別枠は第3停止で初めて金に変わる", async ({
  page,
}) => {
  const s = initial();
  enterBonus(s, "bonus");
  settle(s, "miss");
  Object.assign(s, { upper: true, points: 90, accel: 2, accelLeft: 3 });
  expect(start(s, "bell", () => 0.01)).toBe(true);
  expect(s.spin!.points!.gifts[0].tone).toBe("special");
  await restore(page, s);
  const arrows = page.locator("#accel");
  await expect(arrows).toBeEmpty();
  await expect(arrows).toHaveCSS("animation-duration", "0.29s");
  const order = s.spin!.nav!;
  for (const reel of order.slice(0, 2))
    await page.keyboard.press(String(reel + 1));
  await expect(page.locator("#gifts")).toHaveAttribute("data-tone", "white");
  await expect(page.locator("#giftReveal")).toHaveCount(0);
  await page.keyboard.press(String(order[2] + 1));
  await expect(
    page.locator('#giftReveal [data-tone="special"] .gift-icon'),
  ).toHaveText("MAX");
  await page.clock.runFor(499);
  await expect(page.locator("#points b")).toHaveText("90/100");
  await page.clock.runFor(1);
  await expect(page.locator("#points b")).toHaveText("100/100");
  await page.clock.runFor(2050);
  await expect(page.locator("#points b")).toHaveText("10/100");
  await expect(page.locator("#gifts")).toHaveAttribute("data-tone", "red");
  await page.reload();
  await expect(page.locator("#giftReveal")).toHaveCount(0);
  await expect(page.locator("#points b")).toHaveText("10/100");
});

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

test("最終停止で開封したはずれは再読込で残さない", async ({ page }) => {
  const s = initial();
  enterBonus(s, "bonus");
  settle(s, "miss");
  Object.assign(s, { points: 95, left: 15 });
  expect(start(s, "bell", () => 0.5)).toBe(true);
  await restore(page, s);
  await stopAll(page, s);
  await expect(page.locator("#giftReveal .lid")).toHaveCSS(
    "animation-name",
    "gift-lid",
  );
  await expect(page.locator("#giftReveal .gift-smoke i")).toHaveCount(6);
  await expect(page.locator("#bonusResult")).toBeHidden();
  await page.reload();
  await expect(page.locator("#bonusResult")).toBeHidden();
  await page.keyboard.press("b");
  await expect(page.locator("#bonusResult")).toBeVisible();
  await expect(page.locator("#gifts")).toBeHidden();
});

test("同じ役を3箱で引くと通常、V、Wの順に飛び、着地で対応枠に反映する", async ({
  page,
}) => {
  const s = initial();
  enterBonus(s, "double");
  settle(s, "miss");
  expect(start(s, "strong", () => 0.999)).toBe(true);
  for (const gift of s.spin!.points!.gifts)
    gift.reward = { kind: "lamp", part: 0, level: 1 };
  await restore(page, s);
  await stopAll(page, s);
  const icons = page.locator("#giftReveal .gift-icon");
  await expect(icons).toHaveCount(3);
  await expect(icons.nth(0)).toHaveAttribute("aria-label", "リプレイ Lv.1");
  await expect(icons.nth(0).locator(".gift-shield")).toHaveCount(0);
  await expect(icons.nth(1)).toHaveAttribute("aria-label", "リプレイ Lv.2");
  await expect(icons.nth(1).locator(".gift-shield")).toHaveCount(1);
  await expect(icons.nth(2)).toHaveAttribute("data-part", "4");
  await expect(icons.nth(2)).toHaveAttribute("aria-label", "次回ダブル以上");
  await expect(icons.nth(2).locator(".gift-shield, img")).toHaveCount(0);
  const art = (node: Element) =>
    node.innerHTML
      .replace(/gift-lamp-\d+-/g, "gift-lamp-")
      .replace(' data-appear=""', "");
  const flying = await icons.evaluateAll((nodes) =>
    nodes
      .slice(1)
      .map((node) => node.innerHTML.replace(/gift-lamp-\d+-/g, "gift-lamp-")),
  );
  await expect(icons).toHaveText(["", "", ""]);
  const lamps = page.locator('#skills [data-part="0"],#skills [data-part="4"]');
  await expect(lamps.last()).toHaveAttribute("aria-label", "ダブル消灯");
  const offW = await lamps.last().evaluate(art);
  await page.clock.runFor(2449);
  for (const lamp of await lamps.all())
    await expect(lamp).toHaveAttribute("data-level", "0");
  await page.clock.runFor(1);
  for (const lamp of await lamps.all())
    await expect(lamp).toHaveAttribute("data-level", "2");
  await expect(lamps.last()).toHaveAttribute("aria-label", "次回ダブル以上");
  expect(await lamps.first().evaluate(art)).toBe(flying[0]);
  expect(await lamps.last().evaluate(art)).toBe(flying[1]);
  expect(offW).toBe(flying[1]);
  const gradientIds = await page
    .locator(".gift-lamp linearGradient")
    .evaluateAll((nodes) => nodes.map((node) => node.id));
  expect(new Set(gradientIds).size).toBe(gradientIds.length);
  await page.reload();
  await expect(icons).toHaveCount(0);
  for (const lamp of await lamps.all()) {
    await expect(lamp).toHaveAttribute("data-level", "2");
    await expect(lamp).toHaveCSS("animation-name", "none");
  }
  await expect(lamps.last()).toHaveAttribute("aria-label", "次回ダブル以上");
  await expect(lamps.first().locator(".gift-shield")).toHaveCSS(
    "animation-name",
    "none",
  );
  await expect(page.locator("#skills")).toHaveCSS("animation-name", "none");
  expect(await lamps.first().evaluate(art)).toBe(flying[0]);
  expect(await lamps.last().evaluate(art)).toBe(flying[1]);
});

test("左端の箱がスイカ枠の真上でも横に弧を描き、枠に重なるまで消えない", async ({
  page,
}) => {
  const s = initial();
  enterBonus(s, "double");
  settle(s, "miss");
  expect(start(s, "strong", () => 0.999)).toBe(true);
  s.spin!.points!.gifts[0].reward = { kind: "lamp", part: 2, level: 1 };
  await restore(page, s);
  await stopAll(page, s);
  await page.clock.runFor(1100);
  const icon = page.locator("#giftReveal .gift-icon").first();
  const [peak, arc, seat] = await icon.evaluate((el) => {
    const animation = el.getAnimations()[0];
    animation.pause();
    const { delay = 0, duration } = animation.effect!.getTiming();
    return [0.38, 0.63, 0.88].map((fraction) => {
      animation.currentTime = delay + Number(duration) * fraction;
      const box = el.getBoundingClientRect();
      return {
        x: box.x + box.width / 2,
        y: box.y + box.height / 2,
        opacity: getComputedStyle(el).opacity,
      };
    });
  });
  const lamp = (await page.locator('#skills [data-part="2"]').boundingBox())!;
  expect(arc.x).toBeLessThan(peak.x - lamp.width * 1.5);
  expect(arc.opacity).toBe("1");
  expect(seat.opacity).toBe("1");
  expect(seat.x).toBeCloseTo(lamp.x + lamp.width / 2, 0);
  expect(seat.y).toBeCloseTo(lamp.y + lamp.height / 2, 0);
});
