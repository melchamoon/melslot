import type { Page } from "@playwright/test";
import { period, stopCount } from "../src/engine/reels.ts";
import type { GameState } from "../src/engine/types.ts";
import { initial } from "../src/engine/game.ts";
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
  await expect(page.locator(".hit-lit, .payline-beam")).toHaveCount(0);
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
          document.querySelectorAll(".hit-lit, .payline-beam").length,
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
            const beam = cell.querySelector<HTMLElement>(".payline-beam");
            const lamp = beam
              ?.getAnimations()
              .find(
                (a) =>
                  a instanceof CSSAnimation &&
                  a.animationName === "payline-lens",
              );
            const timing = lamp?.effect?.getTiming();
            if (lamp && timing) {
              lamp.pause();
              lamp.currentTime = timing.delay! + 0.28 * Number(timing.duration);
            }
            const style = beam && getComputedStyle(beam);
            const ray = beam && getComputedStyle(beam, "::before");
            return [
              {
                at: [i, row, Number(cell.dataset.symbol)],
                hidden: getComputedStyle(cell, "::after").animationName,
                lit: getComputedStyle(cell).backgroundImage,
                touch: style?.pointerEvents,
                delay: timing?.delay,
                count: timing?.iterations,
                duration: timing?.duration,
                light: Number(style?.opacity ?? 0),
                trace: ray?.animationName,
                slope: ray && new DOMMatrixReadOnly(ray.transform).b,
                ink: getComputedStyle(cell.querySelector("img")!).opacity,
                behind: beam?.nextElementSibling?.tagName,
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

test("実入賞のマスだけを1回照らす。通常ベルとリプレイは短く、共通ベルとスイカは右下がり", async ({
  page,
}) => {
  await page.goto("/");
  const colors = new Set<string>();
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
    const delays = result.cells.map((c) => c.delay);
    expect(delays).toEqual(flag === "melon" ? [0, 165, 330] : [0, 62, 124]);
    for (const cell of result.cells) {
      expect(cell).toMatchObject({
        trace: "payline-pass",
        touch: "none",
        count: 1,
        ink: "1",
        behind: "IMG",
        hidden: "none",
        duration: flag === "melon" ? 318 : 260,
      });
      expect(cell.light).toBeCloseTo(flag === "melon" ? 1 : 0.62, 1);
      expect(cell.slope).toBeCloseTo(line[2] === 2 ? 27.8 / 62.5 : 0, 3);
      colors.add(cell.lit);
    }
  }
  expect(colors.size).toBe(3);
});

test("左下チェリーの双光とBAR、弱・強セッション目は右端のセッション柄まで。再描画やリロードは静止", async ({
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
    for (const { at, trace, count } of result.cells) {
      expect(trace).toBe(
        at[2] === 2
          ? "payline-ruby"
          : at[2] === 7
            ? "payline-duet"
            : "payline-pass",
      );
      expect(count).toBe(1);
    }
    if (role === "strong")
      expect(result.cells.map((c) => c.delay)).toEqual([0, 138, 276]);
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
            !el.parentElement!.querySelector(".payline-beam")
          );
        }),
      ).toBe(true);
    }
  }
  await page.click("#menu");
  await page.click("#ok");
  await expect(page.locator(".payline-beam")).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".hit-lit")).toHaveCount(3);
  await expect(page.locator(".cell:first-child.hit-lit")).toHaveCount(3);
  await expect(page.locator('.cell[data-symbol="2"]')).toHaveCount(0);
  await expect(page.locator(".payline-beam")).toHaveCount(0);
});

test("逆押しの中段チェリーは左中段の双光のみ。下段のスイカ2つは消灯し、BETで点灯を消す", async ({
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
        count: 1,
        delay: 0,
        duration: 455,
        trace: "payline-ruby",
        ink: "1",
        behind: "IMG",
      },
    ],
  });
  expect(result.cells[0].light).toBeCloseTo(1, 1);
  const fruit = page.locator('#reels .cell:nth-child(3)[data-symbol="4"]');
  await expect(fruit.locator('img[alt="スイカ"]')).toHaveCount(2);
  await expect(
    page.locator(
      '#reels .shutter, #reels .cell[data-symbol="4"]:is(.hit-lit, :has(.payline-beam))',
    ),
  ).toHaveCount(0);
  await expect(page.locator("#reels .hit-lit")).toHaveCount(1);
  await page.click("#menu");
  await page.check("#manualBet");
  await page.click("#ok");
  await expect(page.locator(".payline-beam")).toHaveCount(0);
  await expect(page.locator("#reels .hit-lit")).toHaveCount(1);
  await page.click("#lowerPanel");
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "lever",
  );
  await expect(
    page.locator("#reels .hit-lit, .payline-beam, #reels .shutter"),
  ).toHaveCount(0);
  await expect(fruit).toHaveCount(2);
});

test("取りこぼしとナビ違反は0枚。ボーナス確定の逆回転と確定画は入賞の光を重ねない", async ({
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
  await expect(page.locator(".payline-beam, [data-payline]")).toHaveCount(0);
  await page.clock.runFor(2630);
  await expect(page.locator("#awardArt[data-confirmed]")).toBeVisible();
  const result = await finish(page);
  expect(result.pay).toBe(15);
  expect(result.cells.map((c) => c.light)).toEqual([0, 0, 0]);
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
  await expect(page.locator(".hit-lit, .payline-beam")).toHaveCount(0);
});

test("軽量・オフ・視差効果軽減は中段の入賞位置だけを示し、回転中は消える", async ({
  page,
}) => {
  await page.goto("/");
  for (const mode of ["major", "off", "all"]) {
    await page.click("#menu");
    await page.selectOption("#moviesMode", mode);
    await page.click("#ok");
    if (mode === "all") await page.emulateMedia({ reducedMotion: "reduce" });
    await start(page, "replay");
    const result = await finish(page);
    expect(result.replay).toBe(true);
    expect(result.cells.map((c) => c.light)).toEqual([0, 0, 0]);
    await expect(page.locator(".payline-beam")).toHaveCount(0);
    await expect(page.locator(".cell:nth-child(2).hit-lit")).toHaveCount(3);
  }
});
