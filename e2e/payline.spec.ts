import type { Page } from "@playwright/test";
import { period, stopCount } from "../src/engine/reels.ts";
import type { GameState } from "../src/engine/types.ts";
import { initial, start as spin, stop } from "../src/engine/game.ts";
import { enterBonus } from "./bonus-entry.ts";
import { forceNext } from "./debug.ts";
import { expect, test } from "./fixtures.ts";

test.use({ reducedMotion: "no-preference" });
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
});
async function start(page: Page, flag: string) {
  await forceNext(page, flag);
  await page.click("#lowerPanel");
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator(".hit-lit, [data-flashing]")).toHaveCount(0);
}

// Seek and stop synchronously so a busy renderer cannot move the slide
// window. Sample the lens on the same task, before a short pulse can expire.
function finish(page: Page, miss = false) {
  return page.evaluate(
    ({ miss: dropped, period: cycle, stopCount: slots }) => {
      const read = (): GameState =>
        JSON.parse(localStorage.getItem("melslot.v2")!).s;
      const s = read();
      const targets = s.spin?.role === "melon" ? [14, 14, 2] : [16, 10, 5];
      if (dropped) targets[0] = 11;
      const reels = Array.from(document.querySelectorAll<HTMLElement>(".reel"));
      const before = [];
      for (const i of [2, 1, 0]) {
        before.push(
          document.querySelectorAll(".hit-lit, [data-flashing]").length,
        );
        const motion = reels[i].firstElementChild!.getAnimations()[0];
        if (motion) {
          motion.pause();
          const steps = (s.positions[i] - targets[i] + slots) % slots;
          motion.currentTime = ((steps + 0.5) * cycle) / slots;
        }
        reels[i].click();
      }
      const { lastRole, pay, replay } = read();
      const cells = reels.flatMap((reel, i) =>
        Array.from(reel.querySelectorAll<HTMLElement>(".cell")).flatMap(
          (cell, row) => {
            if (!cell.classList.contains("hit-lit")) return [];
            const lamp = cell.querySelector("canvas");
            const pulse = lamp
              ?.getAnimations()
              .find(
                (a) =>
                  a instanceof CSSAnimation &&
                  a.animationName === "paylinePulse",
              );
            const timing = pulse?.effect?.getTiming();
            const levels =
              pulse && lamp
                ? [0, 75, 100, 575].map((ms) => {
                    pulse.pause();
                    pulse.currentTime = ms;
                    return Number(getComputedStyle(lamp).opacity);
                  })
                : [];
            return [
              {
                at: [i, row, Number(cell.dataset.symbol)],
                delay: timing?.delay,
                count: timing?.iterations,
                duration: timing?.duration,
                levels,
                background: getComputedStyle(cell).backgroundImage,
              },
            ];
          },
        ),
      );
      return { before, lastRole, pay, replay, cells };
    },
    { miss, period, stopCount },
  );
}

test("入賞図柄だけを10Hzで6回光らせて全点灯。共通ベルとスイカは右下がり", async ({
  page,
}) => {
  await page.goto("/");
  for (const [flag, pay, symbol, line] of [
    ["bell", 15, 1, [0, 0, 0]],
    ["common", 15, 1, [0, 1, 2]],
    ["replay", 0, 6, [1, 1, 1]],
    ["melon", 5, 4, [0, 1, 2]],
  ] as const) {
    await start(page, flag);
    const result = await finish(page);
    expect(result).toMatchObject({
      before: [0, 0, 0],
      pay,
      replay: flag === "replay",
    });
    expect(result.cells.map((c) => c.at)).toEqual(
      line.map((row, reel) => [reel, row, symbol]),
    );
    for (const cell of result.cells)
      expect(cell).toMatchObject({
        delay: 0,
        count: 6,
        duration: 100,
        levels: [1, 0.18, 1, 0.18],
        background: "none",
      });
    const lamps = page.locator("#reels .cell:nth-child(-n+3) canvas");
    await expect(lamps).toHaveCount(9);
    expect(
      await lamps.evaluateAll((nodes) =>
        nodes.map((node) => {
          const animations = node.getAnimations();
          const back = animations.find(
            (a) =>
              a instanceof CSSAnimation && a.animationName === "paylineReturn",
          )!;
          for (const a of animations) {
            a.pause();
            a.currentTime = 700;
          }
          return [
            back.effect!.getTiming().delay,
            back.effect!.getTiming().duration,
            getComputedStyle(node).opacity,
          ];
        }),
      ),
    ).toEqual(Array(9).fill([600, 100, "1"]));
  }
});

test("左下チェリーの点滅とBAR、弱・強セッション目は右端のセッション柄まで。再描画やリロードは静止", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  for (const [role, pattern] of [
    ["cherry", [[0, 2, 2]]],
    [
      "chance",
      [
        [0, 1, 6],
        [1, 1, 6],
        [2, 1, 7],
      ],
    ],
    [
      "strong",
      [
        [0, 0, 6],
        [1, 0, 6],
        [2, 0, 7],
      ],
    ],
  ] as const) {
    await start(page, role);
    const result = await finish(page);
    expect(result.before).toEqual([0, 0, 0]);
    expect(result.cells.map((c) => c.at)).toEqual(pattern);
    for (const cell of result.cells)
      expect(cell).toMatchObject({
        delay: 0,
        count: 6,
        duration: 100,
        levels: [1, 0.18, 1, 0.18],
      });
    if (role === "cherry") {
      const plate = page.locator(
        ".reel:first-child .cell:nth-child(2) .bar-label",
      );
      await expect(plate).toHaveText("スマスロめるちゃも");
      expect(
        await plate.evaluate((el) => {
          const label = el.getBoundingClientRect();
          const slot = el.parentElement!.getBoundingClientRect();
          return (
            label.left >= slot.left &&
            label.right <= slot.right &&
            !el.parentElement!.matches(".hit-lit")
          );
        }),
      ).toBe(true);
    }
  }
  await page.click("#menu");
  await page.click("#ok");
  await expect(page.locator("[data-flashing] .hit-lit canvas")).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".hit-lit")).toHaveCount(3);
  await expect(page.locator(".cell:first-child.hit-lit")).toHaveCount(3);
  await expect(page.locator('.cell[data-symbol="2"]')).toHaveCount(0);
  await expect(page.locator("[data-flashing] .hit-lit canvas")).toHaveCount(0);
});

test("逆押しの中段チェリーは左中段だけが点滅。下段のスイカ2つは点滅せず、BETで入賞表示を消す", async ({
  page,
}) => {
  await page.goto("/");
  await start(page, "middleCherry");
  const result = await finish(page);
  expect(result).toMatchObject({
    before: [0, 0, 0],
    lastRole: "middleCherry",
    pay: 2,
    replay: false,
    cells: [
      {
        at: [0, 1, 2],
        count: 6,
        delay: 0,
        duration: 100,
        levels: [1, 0.18, 1, 0.18],
      },
    ],
  });
  const fruit = page.locator('#reels .cell:nth-child(3)[data-symbol="4"]');
  await expect(fruit.locator('img[alt="スイカ"]')).toHaveCount(2);
  for (const lamp of await fruit.locator("canvas").all())
    await expect(lamp).not.toHaveCSS("animation-name", /paylinePulse/);
  await expect(
    page.locator('#reels .shutter, #reels .cell[data-symbol="4"].hit-lit'),
  ).toHaveCount(0);
  await expect(page.locator("#reels .hit-lit")).toHaveCount(1);
  await page.click("#menu");
  await page.click("#ok");
  await expect(page.locator("[data-flashing] .hit-lit canvas")).toHaveCount(0);
  await expect(page.locator("#reels .hit-lit")).toHaveCount(1);
  await page.keyboard.press("b");
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "start",
  );
  await expect(
    page.locator("#reels .hit-lit, [data-flashing], #reels .shutter"),
  ).toHaveCount(0);
  await expect(fruit).toHaveCount(2);
});

test("取りこぼしとナビ違反は0枚。逆回転後のボーナス確定画でも入賞したベルは6回点滅", async ({
  page,
}) => {
  const now = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  await page.goto("/");
  for (const role of ["melon", "cherry"]) {
    await start(page, role);
    expect(await finish(page, true)).toMatchObject({
      cells: [],
      lastRole: "miss",
      pay: 0,
    });
  }
  await start(page, "judge");
  expect((await finish(page)).cells).toEqual([]);
  await forceNext(page, "bell");
  await page.click("#lowerPanel");
  await page.clock.runFor(2000);
  await expect(page.locator(".frame.flash .hit-lit")).toHaveCount(3);
  await expect(page.locator("[data-flashing], [data-payline]")).toHaveCount(0);
  await page.clock.runFor(2630);
  await expect(page.locator("#awardArt[data-confirmed]")).toBeVisible();
  const result = await finish(page);
  expect(result.pay).toBe(15);
  expectSixFlashes(result.cells);
  await page.reload();
  await expect(page.locator("#awardArt[data-confirmed]")).toBeVisible();
  await expect(page.locator(".hit-lit")).toHaveCount(3);
  await expect(page.locator("[data-flashing]")).toHaveCount(0);
  // The navigated payout begins after LIVE JUDGE decides the seven.
  await page.evaluate(
    (state) => {
      const saved = JSON.parse(localStorage.getItem("melslot.v2") ?? "{}");
      localStorage.setItem(
        "melslot.v2",
        JSON.stringify({ levels: {}, sound: false, ...saved, s: state }),
      );
    },
    enterBonus(initial(), "bonus"),
  );
  await page.reload();
  await start(page, "bell");
  await expect(page.locator(".stops button").last()).toHaveAttribute(
    "data-nav",
    "1",
  );
  for (const key of "123") await page.keyboard.press(key);
  await expect(page.locator("#pay")).toHaveText("0");
  await expect(page.locator(".hit-lit, [data-flashing]")).toHaveCount(0);
});

function expectSixFlashes(cells: Awaited<ReturnType<typeof finish>>["cells"]) {
  expect(cells).toHaveLength(3);
  for (const cell of cells)
    expect(cell).toMatchObject({
      count: 6,
      duration: 100,
      levels: [1, 0.18, 1, 0.18],
    });
}

test("セッション告知前の弱セッション目と告知中のリプレイも6回点滅", async ({
  page,
}) => {
  const now = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  await page.goto("/");
  await start(page, "reverse");
  const prior = await finish(page);
  expect(prior.lastRole).toBe("chance");
  expectSixFlashes(prior.cells);
  await forceNext(page, "replay");
  await page.click("#lowerPanel");
  await page.clock.runFor(5000);
  await expect(page.locator(".spinning")).toHaveCount(3);
  const result = await finish(page);
  expect(result.replay).toBe(true);
  expectSixFlashes(result.cells);
});

test("ボーナス最終ゲームの共通ベルも6回点滅", async ({ page }) => {
  const s = enterBonus(initial(), "bonus");
  for (let game = 0; game < 6; game++) {
    spin(s, "common", () => 0.98);
    for (const i of [2, 1, 0]) stop(s, i);
  }
  expect(s.left).toBe(10);
  await page.addInitScript((state) => {
    localStorage.setItem(
      "melslot.v2",
      JSON.stringify({ s: state, levels: {}, sound: false }),
    );
  }, s);
  await page.goto("/");
  await start(page, "common");
  const result = await finish(page);
  expect(result.pay).toBe(15);
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("melslot.v2")!).s.bonusResult,
    ),
  ).toMatchObject({ kind: "bonus" });
  expectSixFlashes(result.cells);
});
