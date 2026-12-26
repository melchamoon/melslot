import { followOrder } from "./aim-reel.ts";
import { addSaveInitScript } from "./save-script.ts";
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
        JSON.parse(window.testSave.getItem("melslot.v3")!).s;
      const s = read();
      const targets =
        s.spin?.role === "melon"
          ? [14, 14, 2]
          : s.spin?.role === "strong"
            ? [11, 11, 3]
            : s.spin?.role === "chance"
              ? [15, 0, 2]
              : s.spin?.role === "middleCherry"
                ? [17, 12, 0]
                : [16, 10, 5];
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
          motion.currentTime = (steps * cycle) / slots;
        }
        reels[i].click();
      }
      const { lastRole, pay, replay } = read();
      const cells = reels.flatMap((reel, i) =>
        Array.from(reel.querySelectorAll<HTMLElement>(".cell")).flatMap(
          (cell, row) => {
            if (!cell.classList.contains("hit-lit")) return [];
            const pulse = cell.getAnimations()[0];
            return [
              {
                at: [i, row, Number(cell.dataset.symbol)],
                signal:
                  pulse instanceof CSSAnimation ? pulse.animationName : "",
                background: getComputedStyle(cell).backgroundImage,
              },
            ];
          },
        ),
      );
      const lamps = reels.flatMap((reel) =>
        Array.from(reel.querySelectorAll(".cell:nth-child(-n+3)")),
      );
      const animations = lamps.flatMap((lamp) => lamp.getAnimations());
      for (const motion of animations) motion.pause();
      const sample = (ms: number) => {
        for (const motion of animations) motion.currentTime = ms;
        return lamps.map((lamp) => getComputedStyle(lamp).filter);
      };
      const frames = [25, 75, 125, 175, 225, 275, 325, 375, 425, 550].map(
        sample,
      );
      return { before, lastRole, pay, replay, cells, frames };
    },
    { miss, period, stopCount },
  );
}

test("ベルは入賞ラインを反転、リプレイは一度減光、スイカは時計回りに中央まで巡って全点灯", async ({
  page,
}) => {
  await page.goto("/");
  for (const [flag, pay, symbol, line] of [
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
    await expect(page.locator("#reels canvas")).toHaveCount(0);
    const { frames } = result;
    expect(frames[9]).toEqual(Array(9).fill("brightness(1)"));
    for (const cell of result.cells) expect(cell.background).toBe("none");
    if (flag === "melon") {
      // Reel-major indices, starting with the top left corner.
      for (const [step, spot] of [0, 3, 6, 7, 8, 5, 2, 1, 4].entries()) {
        expect(frames[step]).toEqual(
          Array.from({ length: 9 }, (_, i) =>
            i === spot ? "brightness(1)" : "brightness(0.22)",
          ),
        );
      }
    } else if (flag === "replay") {
      expect(frames[1]).toEqual(Array(9).fill("brightness(0.28)"));
      expect(frames[4]).toEqual(Array(9).fill("brightness(1)"));
    } else {
      const hits = Array.from(
        { length: 9 },
        (_, i) => line[Math.floor(i / 3)] === i % 3,
      );
      expect(frames[1]).toEqual(
        hits.map((hit) => (hit ? "brightness(1)" : "brightness(0.28)")),
      );
      // Sample the inversion while both classes are on their plateaus.
      expect(frames[3]).toEqual(
        hits.map((hit) => (hit ? "brightness(0.28)" : "brightness(1)")),
      );
    }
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
    expectSignal(result.cells, "paylinePulse", pattern.length);
    expect(result.frames[9]).toEqual(Array(9).fill("brightness(1)"));
    expect(result.frames[0].filter((n) => n === "brightness(1)")).toHaveLength(
      pattern.length,
    );
    if (role === "cherry") {
      const plate = page.locator(
        '.reel:first-child .cell:nth-child(2) img[src$="/bar.png"]',
      );
      await expect(plate).toHaveJSProperty("naturalWidth", 700);
      expect(
        await plate.evaluate((el) => {
          const image = el.getBoundingClientRect();
          const slot = el.parentElement!.getBoundingClientRect();
          return (
            image.left >= slot.left &&
            image.right <= slot.right &&
            !el.parentElement!.matches(".hit-lit")
          );
        }),
      ).toBe(true);
    }
  }
  await page.click("#menu");
  await page.click("#ok");
  await expect(page.locator("[data-flashing] .hit-lit")).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".hit-lit")).toHaveCount(3);
  await expect(page.locator(".cell:first-child.hit-lit")).toHaveCount(3);
  await expect(page.locator('.cell[data-symbol="2"]')).toHaveCount(0);
  await expect(page.locator("[data-flashing] .hit-lit")).toHaveCount(0);
});

test("逆押しの中段チェリーは左中段だけが点滅。下段のスイカは点滅せず、BETで入賞表示を消す", async ({
  page,
}) => {
  await page.goto("/");
  await start(page, "middleCherry");
  const result = await finish(page);
  expect(result).toMatchObject({
    before: [0, 0, 0],
    lastRole: "middleCherry",
    pay: 15,
    replay: false,
    cells: [
      {
        at: [0, 1, 2],
        signal: "paylinePulse",
      },
    ],
  });
  const fruit = page.locator('#reels .cell:nth-child(3)[data-symbol="4"]');
  await expect(fruit.locator('img[alt="スイカ"]')).toHaveCount(1);
  for (const lamp of await fruit.all())
    await expect(lamp).not.toHaveCSS("animation-name", /paylinePulse/);
  await expect(
    page.locator('#reels .shutter, #reels .cell[data-symbol="4"].hit-lit'),
  ).toHaveCount(0);
  await expect(page.locator("#reels .hit-lit")).toHaveCount(1);
  await page.click("#menu");
  await page.click("#ok");
  await expect(page.locator("[data-flashing] .hit-lit")).toHaveCount(0);
  await expect(page.locator("#reels .hit-lit")).toHaveCount(1);
  await page.keyboard.press("b");
  await expect(
    page.locator("#reels .hit-lit, [data-flashing], #reels .shutter"),
  ).toHaveCount(0);
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "start",
    { timeout: 12000 },
  );
  await expect(fruit).toHaveCount(1);
});

test("取りこぼしとナビ違反は0枚。逆回転後のボーナス確定画でもベルの入賞ラインが反転", async ({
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
  await forceNext(page, "common");
  await page.click("#lowerPanel");
  await page.clock.runFor(2000);
  await expect(page.locator(".frame.flash .hit-lit")).toHaveCount(3);
  await expect(page.locator("[data-flashing], [data-payline]")).toHaveCount(0);
  await page.clock.runFor(2630);
  await expect(page.locator("#awardArt[data-confirmed]")).toBeVisible();
  const result = await finish(page);
  expect(result.pay).toBe(15);
  expectSignal(result.cells, "bellInvert");
  await page.reload();
  await expect(page.locator("#awardArt[data-confirmed]")).toBeVisible();
  await expect(page.locator(".hit-lit")).toHaveCount(3);
  await expect(page.locator("[data-flashing]")).toHaveCount(0);
  // The navigated payout begins after LIVE JUDGE decides the seven.
  await page.evaluate(
    (state) => {
      const saved = JSON.parse(window.testSave.getItem("melslot.v3") ?? "{}");
      window.testSave.setItem(
        "melslot.v3",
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
  await page.clock.runFor(700);
  await expect(page.locator("#pay")).toHaveText("1");
  await expect(page.locator(".hit-lit, [data-flashing]")).toHaveCount(0);

  // Aimed and in the shown order, the bells line up in the middle.
  await start(page, "bell");
  await followOrder(page);
  await expect(page.locator(".hit-lit")).toHaveCount(3);
  await page.clock.runFor(700);
  await expect(page.locator("#pay")).toHaveText("15");
  for (const reel of [0, 1, 2]) {
    const cells = page.locator("#reels .reel").nth(reel).locator(".cell");
    await expect(cells.nth(1)).toHaveClass(/hit-lit/);
    await expect(cells.nth(1)).toHaveAttribute("data-symbol", "1");
  }
  await expect(page.locator(".hit-lit")).toHaveCount(3);
});

function expectSignal(
  cells: Awaited<ReturnType<typeof finish>>["cells"],
  signal: string,
  count = 3,
) {
  expect(cells.map((cell) => cell.signal)).toEqual(Array(count).fill(signal));
}

test("セッション告知前の弱セッション目と告知中のリプレイも役ごとに発光", async ({
  page,
}) => {
  const now = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  await page.goto("/");
  await start(page, "reverse");
  const prior = await finish(page);
  expect(prior.lastRole).toBe("chance");
  expectSignal(prior.cells, "paylinePulse");
  await forceNext(page, "replay");
  await page.click("#lowerPanel");
  await page.clock.runFor(5000);
  await expect(page.locator(".spinning")).toHaveCount(3);
  const result = await finish(page);
  expect(result.replay).toBe(true);
  expectSignal(result.cells, "replayDip");
});

test("ボーナス残り10枚でも共通ベルは右下がりのラインが反転し残り枚数を維持する", async ({
  page,
}) => {
  const s = enterBonus(initial(), "bonus");
  for (let game = 0; game < 6; game++) {
    spin(s, "bell", () => 0.98);
    for (const i of [2, 1, 0]) stop(s, i);
  }
  expect(s.left).toBe(10);
  await addSaveInitScript(
    page,
    (state) => {
      window.testSave.setItem(
        "melslot.v3",
        JSON.stringify({ s: state, levels: {}, sound: false }),
      );
    },
    s,
  );
  await page.goto("/");
  await start(page, "common");
  const result = await finish(page);
  expect(result.pay).toBe(15);
  expect(
    await page.evaluate(
      () => JSON.parse(window.testSave.getItem("melslot.v3")!).s,
    ),
  ).toMatchObject({ left: 10, mode: "bonus", bonusResult: null });
  expectSignal(result.cells, "bellInvert");
});
