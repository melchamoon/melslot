import type { Page } from "@playwright/test";
import { initial, start, stop } from "../src/engine/game.ts";
import { openLive } from "../src/engine/results.ts";
import type { GameState } from "../src/engine/types.ts";
import { expect, test } from "./fixtures.ts";

const tours = [
  {
    tier: 0,
    style: "home",
    chain: 0,
    paid: 105,
    camera: "camera",
  },
  {
    tier: 1,
    style: "snapshot",
    chain: 3,
    paid: 1573,
    camera: "snapshot",
  },
  {
    tier: 2,
    style: "sunrise",
    chain: 8,
    paid: 1940,
    camera: "dawn",
  },
];
function lastReel(
  { tier, chain, paid }: (typeof tours)[number],
  role: "miss" | "replay" = "miss",
) {
  const s = initial();
  Object.assign(s, {
    games: 100,
    totalIn: 300,
    best: 120,
    at: 3,
    mode: "rush",
    phase: role === "replay" ? "intro" : "st",
    left: 1,
    upper: tier === 2,
    chain,
  });
  openLive(s);
  s.games += 99;
  s.totalIn += 270;
  s.best = Math.max(s.best, paid);
  s.totalOut = s.earned = paid;
  expect(start(s, role, () => 0.98)).toBe(true);
  stop(s, 2);
  stop(s, 0);
  return s;
}

async function load(page: Page, game: GameState) {
  await page.evaluate((s) => {
    localStorage.setItem(
      "melslot.v2",
      JSON.stringify({ s, levels: {}, sound: false }),
    );
  }, game);
  await page.reload({ waitUntil: "domcontentloaded" });
}
function saved(page: Page) {
  return page.evaluate<GameState>(
    () => JSON.parse(localStorage.getItem("melslot.v2")!).s,
  );
}

function fitCard(card: HTMLElement) {
  for (const animation of card.getAnimations({ subtree: true }))
    animation.finish();
  const frame = card.getBoundingClientRect();
  const visible = Array.from(card.children)
    .filter(
      (el) =>
        el.getClientRects().length &&
        getComputedStyle(el).visibility === "visible" &&
        el.id !== "tourStill",
    )
    .map((el) => ({ name: el.id, rect: el.getBoundingClientRect() }));
  // Firefox computes bottom from top + height, rounding the adjacent edge
  // independently. Keep detecting overlaps of one layout unit (1/60 px).
  const epsilon = 0.01;
  const problems: string[] = [];
  for (const [index, { name, rect: r }] of visible.entries()) {
    if (
      r.left < frame.left ||
      r.right > frame.right ||
      r.top < frame.top ||
      r.bottom > frame.bottom
    )
      problems.push(name + " clipped");
    for (const item of visible.slice(index + 1)) {
      const b = item.rect;
      if (
        r.left < b.right - epsilon &&
        r.right > b.left + epsilon &&
        r.top < b.bottom - epsilon &&
        r.bottom > b.top + epsilon
      )
        problems.push(name + " / " + item.name);
    }
  }
  return problems;
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
});

for (const tour of tours) {
  test(
    tour.style + "の終幕は一枚絵とTOTALで実際の獲得枚数を表示する",
    async ({ page }, info) => {
      await page.setViewportSize({ width: 320, height: 568 });
      await load(page, lastReel(tour));
      const result = page.locator("#recap");
      await expect(result).toBeHidden();
      await page.keyboard.press("2");
      await expect(result).toBeHidden();
      await page.click("#lowerPanel");
      await expect(page.locator(".spinning")).toHaveCount(0);
      await expect(result).toHaveAttribute("data-tier", String(tour.tier));
      await expect(result).toHaveAttribute("data-arrival", "");
      await expect(page.locator("#bonusResult")).toBeHidden();
      await expect(result.locator(":scope > :visible")).toHaveCount(3);
      await expect(result.locator(":scope > :visible").nth(0)).toHaveAttribute(
        "id",
        "tourStill",
      );
      await expect(result.locator(":scope > :visible").nth(1)).toHaveAttribute(
        "id",
        "tourTotal",
      );
      await expect(result.locator(":scope > :visible").nth(2)).toHaveAttribute(
        "id",
        "tourValue",
      );
      await expect(result.locator("#tourTotal")).toHaveText("TOTAL");
      const image = page.locator("#tourStill img[data-ready]");
      await expect(image).toHaveAttribute("data-shot", "live-" + tour.style);
      await expect(image).toHaveCSS("animation-name", "tour-" + tour.camera);
      const number = tour.paid.toLocaleString("ja-JP");
      await expect(page.locator("#tourValue")).toHaveText(number + " 枚");
      const unit = page.locator("#tourValue span:last-child");
      await expect(unit).not.toHaveCSS("font-family", /Dela/);
      await expect(unit).toHaveCSS("font-weight", "700");
      await expect(unit).toHaveCSS("text-shadow", "none");
      await expect(unit).toHaveCSS("transform", "none");
      await expect(page.locator("#tourValue")).toHaveCSS("transform", "none");
      await expect(page.locator("#tourValue")).toHaveAttribute(
        "aria-label",
        "TOTAL " + number + " 枚",
      );
      const digits = await page
        .locator("#tourValue [data-figure]")
        .evaluateAll((els) =>
          els.map((el) => ({
            delay: parseFloat(getComputedStyle(el).animationDelay),
            name: getComputedStyle(el).animationName,
            text: el.textContent,
          })),
        );
      expect(digits.map((d) => d.text).join("")).toBe(number);
      expect(digits).toHaveLength(String(tour.paid).length);
      for (const [i, digit] of digits.entries()) {
        expect(digit.name).toBe("tour-digit");
        if (i) expect(digit.delay).toBeGreaterThan(digits[i - 1].delay);
      }
      await page.evaluate(() => document.fonts.ready);
      for (const [width, height] of [
        [320, 568],
        [390, 844],
        [460, 914],
        [1440, 900],
      ]) {
        await page.setViewportSize({ width, height });
        expect(await result.evaluate(fitCard), String(width)).toEqual([]);
        if (width === 320 || width === 390)
          await page.locator(".lcd").screenshot({
            path: info.outputPath("tour-" + tour.style + "-" + width + ".png"),
          });
      }
      const figures = (await saved(page)).lives[0];
      expect(figures).toMatchObject({
        end: 200,
        games: 100,
        chain: tour.chain,
        paid: tour.paid,
        net: tour.paid - 273,
      });
      await page.reload();
      await expect(result).not.toHaveAttribute("data-arrival", "");
      await expect(result.locator("#tourTotal")).toBeVisible();
      await expect(page.locator("#tourValue")).toHaveText(number + " 枚");
      await expect(page.locator("#tourValue [data-figure]").first()).toHaveCSS(
        "animation-name",
        "none",
      );
      expect((await saved(page)).lives[0]).toEqual(figures);
    },
  );
}

test("終演の成績は液晶のタップ・メニュー・BET・再読込で消えず、次のレバーで閉じる", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const state = lastReel(tours[1]);
  await load(page, state);
  await page.keyboard.press("2");
  await page.keyboard.press("b");
  const card = page.locator("#recap");
  const checkResult = async () => {
    await expect(card.locator("button, [role=button], [tabindex]")).toHaveCount(
      0,
    );
    await expect(card.locator("#tourStill img[data-ready]")).toBeVisible();
    await expect(card.locator("#tourValue")).toBeVisible();
    await expect(card.locator("#tourValue")).toHaveText("1,573 枚");
  };
  await checkResult();
  const before = await saved(page);
  // The lower-right corner used to have an oversized invisible touch target.
  const corner = await card.evaluate((el) => {
    const { left, top, width, height } = el.getBoundingClientRect();
    const x = width * 0.88;
    const y = height * 0.92;
    return {
      x,
      y,
      intercepted: el.contains(document.elementFromPoint(left + x, top + y)),
    };
  });
  expect(corner.intercepted).toBe(false);
  const lcd = page.locator(".lcd");
  await lcd.click({ position: { x: 25, y: 35 } });
  await checkResult();
  await lcd.click({ position: { x: corner.x, y: corner.y } });
  await checkResult();
  expect(await saved(page)).toEqual(before);
  await page.click("#menu");
  await page.click("#ok");
  await checkResult();
  await page.keyboard.press("b");
  expect((await saved(page)).bet).toBe(true);
  await checkResult();
  await page.reload();
  await checkResult();
  await page.click("#lever");
  await expect(card).toBeHidden();
  await expect(page.locator(".spinning")).toHaveCount(3);
  expect((await saved(page)).lives).toEqual(before.lives);
});

test("動き軽減時は一枚絵と獲得枚数を静止表示し、旧記録や大きな枚数も表示する", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const s = lastReel(tours[2]);
  await load(page, s);
  await page.keyboard.press("2");
  await page.click("#lowerPanel");
  await expect(page.locator("#tourStill img[data-ready]")).toBeVisible();
  await expect(page.locator("#recap button")).toHaveCount(0);
  await expect(page.locator("#tourValue")).toHaveText("1,940 枚");
  expect(
    await page
      .locator("#recap")
      .evaluate((el) => el.getAnimations({ subtree: true }).length),
  ).toBe(0);
  const game = await saved(page);
  Object.assign(game.lives[0], { games: null, net: null, best: false });
  await load(page, game);
  await expect(page.locator("#tourValue")).toHaveText("1,940 枚");
  const max = Number.MAX_SAFE_INTEGER;
  Object.assign(game.lives[0], {
    paid: max,
    net: -max,
    games: max,
    chain: max,
  });
  await page.setViewportSize({ width: 320, height: 568 });
  await load(page, game);
  await expect(page.locator("#tourStill img[data-ready]")).toBeVisible();
  await expect(page.locator("#recap button")).toHaveCount(0);
  await expect(page.locator("#tourValue")).toHaveText(
    max.toLocaleString("ja-JP") + " 枚",
  );
  expect(await page.locator("#recap").evaluate(fitCard)).toEqual([]);
});

test("終幕の一枚が遅れても金額は見え、次ゲームで画像が届いても前の絵は出ない", async ({
  page,
}) => {
  let release!: () => void;
  const gate = new Promise<void>((yes) => {
    release = yes;
  });
  const url = /live-home[.]jpg$/;
  const asked = page.waitForRequest(url);
  await page.route(url, async (route) => {
    await gate;
    await route.abort();
  });
  try {
    await load(page, lastReel(tours[0]));
    await asked;
    await page.keyboard.press("2");
    await page.click("#lowerPanel");
    await expect(page.locator("#tourValue")).toHaveText("105 枚");
    await expect(page.locator("#tourValue")).toBeVisible();
    await expect(page.locator("#tourStill img[data-ready]")).toHaveCount(0);
    await page.keyboard.press("Space");
    await expect(page.locator(".spinning")).toHaveCount(3);
  } finally {
    release();
  }
  await page.waitForLoadState();
  await expect(page.locator("#tourStill img")).toHaveCount(0);
  await expect(page.locator("#recap")).toBeHidden();
});

test("リプレイで終演したときは無料でリザルトを表示し、次のタップで回る", async ({
  page,
}) => {
  await load(page, lastReel(tours[0], "replay"));
  await page.keyboard.press("2");
  const { coins, games, totalIn } = await saved(page);
  const control = page.locator("#lowerPanel");
  await expect(control).toHaveAttribute("data-action", "bet");
  await control.click();
  await expect(page.locator("#recap")).toBeVisible();
  expect(await saved(page)).toMatchObject({
    coins,
    games,
    totalIn,
    bet: false,
    replay: true,
    spin: null,
  });
  await page.reload();
  await expect(page.locator("#recap")).toBeVisible();
  await expect(control).toHaveAttribute("data-action", "replay");
  await control.click();
  await expect(page.locator("#recap")).toBeHidden();
  await expect(page.locator(".spinning")).toHaveCount(3);
  expect(await saved(page)).toMatchObject({
    coins,
    games,
    totalIn,
    bet: false,
    replay: false,
  });
});
