import type { Page } from "@playwright/test";
import { describe } from "../src/debug/draw-plans.ts";
import { initial, start, stop as settleReel } from "../src/engine/game.ts";
import { isMove, moves, withStory } from "../src/engine/hold-story.ts";
import type { Snapshot } from "../src/engine/types.ts";
import { forceDetails } from "./debug.ts";
import { productionURL } from "./ports.ts";
import { test, expect, fixQuestionRoll } from "./fixtures.ts";

const read = (page: Page): Promise<Snapshot> =>
  page.evaluate(() => JSON.parse(localStorage.getItem("melslot.v2")!));
async function stop(page: Page, order = "123") {
  for (const key of order) await page.keyboard.press(key);
}
async function prepare(page: Page) {
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.goto("/");
  await page.click("#menu");
  await page.click("#ok");
}

test("本番には最終色の選択欄を出さず、ローカルの未使用の虹指定を読み込まない", async ({
  page,
}) => {
  const details = describe("hold", {
    phase: "main",
    holdPeak: "5",
    move: "1",
  }).data;
  await page.addInitScript(
    (preset) => {
      if (!localStorage.getItem("melslot.v2"))
        localStorage.setItem("melslot.v2", JSON.stringify(preset));
      Math.random = () => 0.98;
    },
    {
      s: initial(),
      sound: false,
      levels: {},
      debug: { force: "hold", details },
    },
  );
  await page.goto(productionURL + "?debug=1&force=hold&holdPeak=5&move=red");
  await expect(
    page.locator("#debugToggle, #debugPanel, #draw-holdPeak, #draw-move"),
  ).toHaveCount(0);
  await page.click("#lowerPanel");
  const saved = await read(page);
  expect(saved.debug).toBeUndefined();
  expect(saved.s.spin?.forced).toBe(false);
  await stop(page);
  expect((await read(page)).s.hold).toBeNull();
});

import { finishReveal } from "./award-controls.ts";
test("320pxでチャージ3Gの各画角を停止と復元で保ち、赤枠から必殺技へ", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await prepare(page);
  await forceDetails(page, "hold", {
    phase: "main",
    hold: "judge",
    move: "5",
    cutIn: "red",
    holdPeak: "4",
    holdTotal: "4",
  });
  const pull = () => page.keyboard.press("Space");
  await pull();
  await stop(page);
  const art = page.locator("#stStory > img.ready"),
    lcd = page.locator(".lcd");
  for (let n = 1; n <= 12; n++) {
    if (n % 4 === 1) {
      await pull();
      if (n === 1) await finishReveal(page);
    } else await stop(page, "312"[(n - 2) % 4]);
    await expect(art).toHaveAttribute(
      "src",
      new RegExp(
        "st-charge-" + [1, 6, 12][Math.floor((n - 1) / 4)] + "[.]jpg$",
      ),
    );
    await expect(lcd).toHaveAttribute(
      "data-st-level",
      n <= 4 ? "1" : n <= 8 ? "3" : "4",
    );
    await expect(art).toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, 0)");
    if (n === 6) {
      await page.reload();
      await expect(art).toHaveAttribute("src", /st-charge-6.jpg$/);
      await expect(lcd).toHaveAttribute("data-st-level", "3");
      expect(await art.evaluate((el) => el.getAnimations().length)).toBe(0);
    }
  }
  await expect(lcd).toHaveAttribute("data-st-level", "4");
  await lcd.screenshot({ path: info.outputPath("charge.png") });
  await pull();
  await expect(page.locator("#stStory .st-last-cut")).toHaveCount(0);
  await expect(page.locator("#stStory > b")).toHaveText("紅蓮ストローク");
  await expect(art).toHaveAttribute("src", /st-move-5.jpg$/);
  await expect(lcd).toHaveAttribute("data-st-level", "4");
  await lcd.screenshot({ path: info.outputPath("move.png") });
  for (const [i, k] of ["1", "2", "3"].entries()) {
    await expect(page.locator(".focus-lines")).toBeHidden();
    await stop(page, k);
    if (i === 0)
      await expect(
        page.locator(
          '#stStory .st-last-cut[data-cut="red"][data-face="string"]',
        ),
      ).toBeVisible();
    await expect(page.locator("#stStory > .st-detail")).toHaveCount(
      i === 2 ? 1 : 0,
    );
    await expect
      .poll(() =>
        art.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a),
      )
      .toBeCloseTo([1.02, 1.02, 3.3][i], 3);
    await expect(page.locator("#stStory > b")).toHaveText("紅蓮ストローク");
  }
  await expect(page.locator(".focus-lines")).toBeVisible();
  await expect(page.locator("#stStory .st-last-cut")).toHaveCount(0);
  const shout = page.locator("#suspense[data-shout] svg");
  await expect(shout).toHaveAccessibleName("響かせろ！");
  const last = shout.locator(".shout-beat").last();
  await expect(last).toHaveCSS("animation-delay", "0.112s");
  await lcd.screenshot({ path: info.outputPath("finish.png") });
  await page.reload();
  await expect(page.locator(".focus-lines")).toBeVisible();
  await expect(shout).toHaveAccessibleName("響かせろ！");
  await expect(last).toHaveCSS("animation-name", "none");
  const close = page.locator("#stStory > .st-detail");
  await expect(close).toHaveAttribute("src", /st-close-5[.]jpg$/);
  expect(await close.evaluate((el) => el.getAnimations().length)).toBe(0);
  await expect(page.locator("#stStory")).toHaveAttribute(
    "data-step",
    "suspense",
  );
  await expect(lcd).toHaveAttribute("data-st-level", "4");
  expect(
    await art.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a),
  ).toBeCloseTo(3.3);
});
for (const [ultimate, initialMove, revivalMove, line] of [
  [true, 4, 9, "決めろ、二人で！"],
  [false, 4, 8, "響かせろ！"],
  [false, 5, 7, "叩き込め！"],
] as const)
  test(
    "失敗画面を復元後に復活技から再判定 " + revivalMove,
    async ({ page }, info) => {
      await page.setViewportSize({ width: 320, height: 568 });
      await prepare(page);
      await forceDetails(page, "hold", {
        phase: "main",
        hold: "overturn",
        ...(ultimate ? { ultimate: "on" } : {}),
        move: String(initialMove),
        holdTotal: ultimate ? "4" : "2",
        holdLeft: "1",
      });
      const pull = () => page.keyboard.press("Space");
      for (let i = 0; i < 3; i++) {
        await pull();
        await stop(page);
      }
      await page.reload();
      await expect(page.locator("#failure")).toBeVisible();
      const now = Date.UTC(2026, 0, 1);
      await page.clock.install({ time: now });
      await page.clock.pauseAt(now + 60000);
      await pull();
      await expect(page.locator(".st-revival")).toBeVisible();
      await stop(page, "1");
      await page.clock.runFor(1200);
      await expect(page.locator(".st-revival")).toHaveCount(0);
      await expect(page.locator("#stStory[data-pursuit] > b")).toBeEmpty();
      await page.clock.runFor(480);
      await expect(page.locator("#stStory .st-last-cut")).toHaveCount(0);
      await expect(page.locator("#stStory[data-pursuit] > b")).toHaveText(
        moves[revivalMove - 1],
      );
      await expect(page.locator(".lcd")).toHaveAttribute(
        "data-st-level",
        ultimate ? "5" : "3",
      );
      await techniqueLayout(page, revivalMove, info.outputPath("revival"));
      await page.clock.resume();
      await stop(page, "1");
      await expect(page.locator("#stStory > b")).toHaveText(
        moves[revivalMove - 1],
      );
      await expect(
        page.locator(
          `#stStory .st-last-cut[data-cut="${ultimate ? "rainbow" : "red"}"]`,
        ),
      ).toBeVisible();
      await stop(page, "23");
      await expect(page.locator(".focus-lines")).toBeVisible();
      await expect(
        page.locator("#suspense[data-shout] svg"),
      ).toHaveAccessibleName(line);
      await page.reload();
      await pull();
      await finishReveal(page);
      await expect(page.locator("#awardArt")).toBeVisible();
      expect((await read(page)).s.rematch).toBeNull();
    },
  );

for (const [move, line, gold] of [
  [1, "叩き込め！", false],
  [2, "響かせろ！", false],
  [3, "決めろ、二人で！", false],
  [4, "叩き込め！", false],
  [6, "決めろ、二人で！", false],
  [7, "叩き込め！", false],
  [8, "響かせろ！", false],
  [6, "最高の一音を、今！", true],
] as const) {
  test(`必殺技${move}の第3停止で${line}が液晶内に収まる`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await fixQuestionRoll(page, move === 1 ? 0.005 : 0.98);
    await prepare(page);
    await forceDetails(page, "hold", {
      phase: "st",
      hold: "judge",
      move: String(move),
      ...(gold ? { holdV: "on" } : {}),
      holdTotal: "2",
      holdLeft: "1",
    });
    await page.keyboard.press("Space");
    await stop(page);
    const now = Date.UTC(2026, 0, 1);
    await page.clock.install({ time: now });
    await page.clock.pauseAt(now + 60000);
    await page.keyboard.press("Space");
    const heading = page.locator("#stStory > b");
    await page.clock.runFor(480);
    await expect(heading).toHaveAttribute("data-moving", "");
    await page.clock.runFor(move === 1 ? 100 : move === 2 ? 550 : 1000);
    await stop(page, "1");
    await expect(heading).toHaveText(moves[move - 1]);
    await page.clock.resume();
    await stop(page, "23");
    const shout = page.locator("#suspense[data-shout] svg");
    await expect(shout).toHaveAccessibleName(line);
    await expect(shout.locator("text").first()).toHaveCSS(
      "font-family",
      /Melslot Sans/,
    );
    await expect(shout.locator("text").first()).toHaveCSS("font-weight", "900");
    if (move === 6 && !gold && info.project.name === "chrome") {
      const client = await page.context().newCDPSession(page);
      try {
        await client.send("DOM.enable");
        await client.send("CSS.enable");
        const { root } = await client.send("DOM.getDocument");
        const { nodeIds } = await client.send("DOM.querySelectorAll", {
          nodeId: root.nodeId,
          selector: "#suspense[data-shout] svg text",
        });
        expect(nodeIds).toHaveLength(Array.from(line).length);
        for (const nodeId of nodeIds) {
          const { fonts } = await client.send("CSS.getPlatformFontsForNode", {
            nodeId,
          });
          expect(fonts).toEqual([
            expect.objectContaining({
              familyName: expect.stringMatching(/^Noto Sans JP(?:\s|$)/),
              isCustomFont: true,
            }),
          ]);
        }
      } finally {
        await client.detach();
      }
    }
    await expect(shout.locator(".shout-beat").first()).toHaveCSS(
      "stroke",
      move === 1 ? "rgb(173, 0, 36)" : "rgb(17, 22, 48)",
    );
    await shout.evaluate(async (el) => {
      await Promise.all(
        el.getAnimations({ subtree: true }).map((a) => a.finished),
      );
    });
    expect(
      await shout.evaluate((el) => {
        const box = el.getBoundingClientRect();
        return Array.from(el.querySelectorAll("text")).every((c) => {
          const rect = c.getBoundingClientRect();
          return (
            rect.left >= box.left &&
            rect.right <= box.right &&
            rect.top >= box.top &&
            rect.bottom <= box.bottom
          );
        });
      }),
    ).toBe(true);
    await page
      .locator(".lcd")
      .screenshot({ path: info.outputPath("shout.png") });
  });
}

async function techniqueLayout(page: Page, move: number, path: string) {
  const heading = page.locator("#stStory > b");
  await expect(heading).toHaveText(moves[move - 1]);
  await expect(heading).toHaveAccessibleName(moves[move - 1]);
  await expect(heading).toHaveAttribute(
    "data-face",
    move === 9 ? "2" : move >= 6 ? "1" : "0",
  );
  await expect(page.locator(".lyric")).toBeEmpty();
  const screen = page.locator(".lcd");
  const split = [2, 2, 3, 2, 2, 3, 2, 2, 7][move - 1];
  const complete = 450;
  const merge = Math.max(435, complete + 145);
  await expect(heading).toHaveAttribute("data-moving", "");
  await page.clock.runFor(complete + 32);
  const rows = await heading.locator("i").evaluateAll((glyphs, cut) => {
    const lcd = glyphs[0].closest(".lcd")!.getBoundingClientRect();
    return [glyphs.slice(0, cut), glyphs.slice(cut)].map((row) =>
      row.map((glyph) => {
        const r = glyph.getBoundingClientRect();
        return {
          x: ((r.left + r.width / 2 - lcd.left) / lcd.width) * 100,
          y: ((r.top + r.height / 2 - lcd.top) / lcd.width) * 100,
          shown: getComputedStyle(glyph).opacity === "1",
        };
      }),
    );
  }, split);
  for (const [i, row] of rows.entries()) {
    expect(row.every((glyph) => glyph.shown)).toBe(true);
    expect(
      row.reduce((sum, glyph) => sum + glyph.x, 0) / row.length,
    ).toBeCloseTo(i ? 54 : 46, 0);
    expect(
      row.reduce((sum, glyph) => sum + glyph.y, 0) / row.length,
    ).toBeCloseTo(i ? 38 : 18, 0);
  }
  await screen.screenshot({ path: path + "-rows.png" });
  await page.clock.runFor(merge + 280 - complete + 40);
  await screen.screenshot({ path: path + "-land.png" });
  await expect(heading.locator("i")).toHaveCount(moves[move - 1].length);
  expect(
    await heading.evaluate((el) => {
      const lcd = el.closest(".lcd")!.getBoundingClientRect();
      const name = el.getBoundingClientRect();
      return (
        Math.abs(lcd.right - name.right - lcd.width * 0.04) < 1 &&
        Math.abs(lcd.bottom - name.bottom - lcd.height * 0.03) < 1 &&
        Array.from(el.querySelectorAll("i")).every((glyph) => {
          const r = glyph.getBoundingClientRect();
          return (
            r.left >= lcd.left &&
            r.right <= lcd.right &&
            r.top >= lcd.top &&
            r.bottom <= lcd.bottom &&
            getComputedStyle(glyph).opacity === "1"
          );
        })
      );
    }),
  ).toBe(true);
}

for (const move of [1, 2, 3, 4, 5, 6, 7, 8]) {
  test(`通常遊技の技番号${move}を二段から右下へ表示し、停止・復元に追従する`, async ({
    page,
  }, info) => {
    assertMove(move);
    const s = { ...initial(), mode: "rush", phase: "main", left: 5 } as const;
    const state = {
      ...s,
      hold: withStory(s, {
        total: 2,
        left: 2,
        part: 1,
        move,
        peak: 3,
        cutIn: "none",
      }),
    };
    expect(start(state, "", () => 0.98)).toBe(true);
    for (const reel of [0, 1, 2]) expect(settleReel(state, reel)).toBe(true);
    await page.setViewportSize({ width: 320, height: 568 });
    await page.addInitScript((saved) => {
      Math.random = () => 0.98;
      if (!localStorage.getItem("melslot.v2"))
        localStorage.setItem(
          "melslot.v2",
          JSON.stringify({ s: saved, sound: false, levels: {} }),
        );
    }, state);
    const now = Date.UTC(2026, 0, 1);
    await page.clock.install({ time: now });
    await page.clock.pauseAt(now + 60000);
    await page.goto("/");
    await expect(page.locator("#stStory > b")).toHaveText("HOLD");
    await page.keyboard.press("Space");
    const heading = page.locator("#stStory > b");
    await page.clock.runFor(480);
    await expect(heading).toHaveAttribute("data-moving", "");
    await techniqueLayout(page, move, info.outputPath("move"));
    await page.reload();
    await expect(heading).not.toHaveAttribute("data-moving", "");
    await expect(heading).toHaveText(moves[move - 1]);
    await expect(page.locator(".st-dissolve")).toHaveCount(0);
    await stop(page, "1");
    await expect(heading).toHaveText(moves[move - 1]);
    await expect(page.locator(".st-last-cut")).toHaveCount(0);
    await page.reload();
    await expect(heading).toHaveText(moves[move - 1]);
    await stop(page, "23");
    await expect(page.locator(".focus-lines")).toBeVisible();
    if (move <= 4) {
      await page.evaluate((saved) => {
        localStorage.setItem(
          "melslot.v2",
          JSON.stringify({ s: saved, sound: false, levels: {} }),
        );
      }, state);
      await page.reload();
      await expect(heading).toHaveText("HOLD");
      await page.keyboard.press("Space");
      await page.clock.runFor(
        480 + (move === 1 || move === 4 ? 100 : move === 2 ? 550 : 1000),
      );
      if (move === 4) {
        await page.locator("#menu").evaluate((el: HTMLElement) => el.click());
        await page.clock.runFor(32);
        await expect(heading).not.toHaveAttribute("data-moving", "");
        await expect(heading).toHaveText(moves[move - 1]);
        await page.locator("#ok").evaluate((el: HTMLElement) => el.click());
        await page.clock.runFor(32);
        await expect(heading).not.toHaveAttribute("data-moving", "");
      }
      await stop(page, "1");
      await expect(heading).toHaveText(moves[move - 1]);
      await stop(page, "23");
      await expect(page.locator(".focus-lines")).toBeVisible();
    }
  });
}
function assertMove(
  move: number,
): asserts move is import("../src/engine/types.ts").Technique {
  if (!isMove(move)) throw new Error("Invalid technique");
}
