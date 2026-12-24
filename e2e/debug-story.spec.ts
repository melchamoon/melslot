import { addSaveInitScript } from "./save-script.ts";
import { observeTakes, readyTakes, playLog } from "./takes.ts";
import type { Page } from "@playwright/test";
import { describe } from "../src/debug/draw-plans.ts";
import { initial, start, stop as settleReel } from "../src/engine/game.ts";
import { isMove, moves, withStory } from "../src/engine/hold-story.ts";
import type { Snapshot } from "../src/engine/types.ts";
import { forceDetails } from "./debug.ts";
import { productionURL } from "./ports.ts";
import { test, expect, fixQuestionRoll } from "./fixtures.ts";

const read = (page: Page): Promise<Snapshot> =>
  page.evaluate(() => JSON.parse(window.testSave.getItem("melslot.v3")!));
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
  await addSaveInitScript(
    page,
    (preset) => {
      if (!localStorage.getItem("melslot.v3"))
        window.testSave.setItem("melslot.v3", JSON.stringify(preset));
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

declare global {
  interface Window {
    episodeLines: { delay: number; hits: number }[];
  }
}
// A late frame delays the event and its sound alike, so the gap between two
// sounds follows the load of the machine. Record the delay each line was given,
// and how many sounds had played once its own event was handled. The animation
// itself may already be over by then.
function watchEpisode(page: Page) {
  return page.evaluate(() => {
    window.episodeLines = [];
    document.addEventListener("animationstart", (event) => {
      const { animationName, target } = event;
      if (animationName !== "episode-line" || !(target instanceof Element))
        return;
      window.episodeLines.push({
        delay: parseFloat(getComputedStyle(target).animationDelay) * 1000,
        hits: window.takes.played.filter((t) => t.key === "episodeHit").length,
      });
    });
  });
}
test("320pxでチャージ3Gの各画角を停止と復元で保ち、赤枠から必殺技へ", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await observeTakes(page);
  await prepare(page);
  await readyTakes(page);
  await forceDetails(page, "hold", {
    phase: "main",
    hold: "judge",
    move: "8",
    cutIn: "red",
    holdTotal: "4",
  });
  await watchEpisode(page);
  const pull = () => page.keyboard.press("Space");
  await pull();
  await stop(page);
  const art = page.locator("#stStory > img.ready"),
    lcd = page.locator(".lcd");
  const episode = page.locator(".st-episode");
  const gauge = page.getByRole("meter", { name: "必殺ゲージ" });
  // The first two stops keep the reel's own strike. The third, which adds the
  // most to the gauge, strikes harder.
  let entry = 3;
  const strikes = async () =>
    (await playLog(page))
      .map((t) => t.key)
      .filter((key) => key === "reelStop" || key === "judgeStop2")
      .slice(entry);
  const struck: string[] = [];
  let charge = 0;
  for (let n = 1; n <= 12; n++) {
    if (n % 4 === 1) {
      await pull();
      if (n === 1) await finishReveal(page);
    } else {
      await stop(page, "312"[(n - 2) % 4]);
      struck.push(n % 4 === 0 ? "judgeStop2" : "reelStop");
    }
    expect(await strikes()).toEqual(struck);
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
    await expect(page.locator("#stStory .st-last-cut")).toHaveCount(0);
    await expect(gauge).toBeVisible();
    const next = Number(await gauge.getAttribute("aria-valuenow"));
    if (n % 4 === 1) expect(next).toBe(n === 1 ? 0 : n === 5 ? 9 : 17);
    else expect([1, 2, 3, 4]).toContain(next - charge);
    if (n % 4 === 0) expect(next).toBeGreaterThanOrEqual(n * 2 - 3);
    expect(next).toBeLessThanOrEqual(Math.ceil(n / 4) * 8);
    charge = next;
    await expect(gauge.locator(".lit")).toHaveCount(charge);
    const stage = page.locator(".st-episode-stage");
    await expect(stage).toBeVisible();
    await expect(stage).toHaveText("必殺ライブチャレンジ");
    if (n <= 4) await expect(episode).toBeVisible();
    else await expect(episode).toBeHidden();
    if (n === 1) {
      await expect(episode.locator("text:not([aria-hidden])")).toHaveText([
        "必殺ライブチャレンジ",
        "ライブで",
        "必殺技",
        "を決めろ！",
        "成功でボーナス！？",
      ]);
      await expect(episode.locator("text").last()).toHaveCSS(
        "fill",
        "rgb(7, 13, 33)",
      );
    }
    if (n === 4) {
      await episode.evaluate(async (el) => {
        await Promise.all(
          el.getAnimations({ subtree: true }).map((a) => a.finished),
        );
      });
      const hits = async () =>
        (await playLog(page)).filter((t) => t.key === "episodeHit");
      expect(
        (await playLog(page)).filter(
          (t) => t.key === "normalCut" || t.key === "hotCut",
        ),
      ).toHaveLength(0);
      expect(await hits()).toHaveLength(3);
      const lines = await page.evaluate(() => window.episodeLines);
      // Each line strikes once, with its own entrance, 280ms after the last.
      expect(lines.map((line) => line.hits)).toEqual([1, 2, 3]);
      for (let i = 1; i < lines.length; i++)
        expect(lines[i].delay - lines[i - 1].delay).toBeCloseTo(280, 1);
      await lcd.screenshot({ path: info.outputPath("episode.png") });
      await page.reload();
      await expect(episode).toBeVisible();
      await readyTakes(page);
      expect(await hits()).toHaveLength(0);
      expect(
        await episode.evaluate(
          (el) => el.getAnimations({ subtree: true }).length,
        ),
      ).toBe(0);
    }
    if (n === 6) {
      await page.reload();
      await expect(art).toHaveAttribute("src", /st-charge-6.jpg$/);
      await expect(lcd).toHaveAttribute("data-st-level", "3");
      expect(await art.evaluate((el) => el.getAnimations().length)).toBe(0);
    }
    if (n === 4 || n === 6) {
      await readyTakes(page);
      struck.length = entry = 0;
      expect(await strikes()).toEqual([]);
      await expect(gauge.locator(".lit")).toHaveCount(charge);
      expect(
        await gauge.evaluate(
          (el) => el.getAnimations({ subtree: true }).length,
        ),
      ).toBe(0);
    }
  }
  await expect(lcd).toHaveAttribute("data-st-level", "4");
  await lcd.screenshot({ path: info.outputPath("charge.png") });
  await pull();
  await expect(page.locator("#stStory .st-last-cut")).toHaveCount(0);
  await expect(page.locator("#stStory > b")).toHaveText("天空ハーモニクス");
  await expect(gauge).toBeHidden();
  await expect(art).toHaveAttribute("src", /st-move-8.jpg$/);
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
      .toBeCloseTo([1.02, 1.02, 4.4][i], 3);
    await expect(page.locator("#stStory > b")).toHaveText("天空ハーモニクス");
  }
  // The special move's own stops never strike harder.
  expect((await strikes()).filter((key) => key !== "reelStop")).toEqual(
    struck.filter((key) => key !== "reelStop"),
  );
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
  await expect(close).toHaveAttribute("src", /st-close-8[.]jpg$/);
  expect(await close.evaluate((el) => el.getAnimations().length)).toBe(0);
  await expect(page.locator("#stStory")).toHaveAttribute(
    "data-step",
    "suspense",
  );
  await expect(lcd).toHaveAttribute("data-st-level", "4");
  expect(
    await art.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a),
  ).toBeCloseTo(4.4);
});
for (const [initialMove, total] of [
  [1, 2],
  [3, 3],
  [8, 4],
] as const)
  test(
    "失敗画面を復元後に復活技から再判定 " + initialMove,
    async ({ page }, info) => {
      await page.setViewportSize({ width: 320, height: 568 });
      await prepare(page);
      await forceDetails(page, "hold", {
        phase: "main",
        hold: "overturn",
        move: String(initialMove),
        holdTotal: String(total),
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
        moves[8],
      );
      await expect(page.locator(".lcd")).toHaveAttribute("data-st-level", "5");
      await techniqueLayout(page, 9, info.outputPath("revival"));
      await page.clock.resume();
      await stop(page, "1");
      await expect(page.locator("#stStory > b")).toHaveText(moves[8]);
      await expect(
        page.locator(`#stStory .st-last-cut[data-cut="rainbow"]`),
      ).toBeVisible();
      await stop(page, "23");
      await expect(page.locator(".focus-lines")).toBeVisible();
      await expect(
        page.locator("#suspense[data-shout] svg"),
      ).toHaveAccessibleName("決めろ、二人で！");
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
      holdTotal: String(move <= 2 ? 2 : move <= 5 ? 3 : 4),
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
        // Only Firefox counts the stroke in the client rect of a letter.
        return Array.from(el.querySelectorAll("text")).every((c) => {
          const { x, y, width, height } = c.getBBox();
          const matrix = c.getScreenCTM()!;
          return [
            [x, y],
            [x + width, y],
            [x, y + height],
            [x + width, y + height],
          ].every(([px, py]) => {
            const corner = new DOMPoint(px, py).matrixTransform(matrix);
            return (
              corner.x >= box.left &&
              corner.x <= box.right &&
              corner.y >= box.top &&
              corner.y <= box.bottom
            );
          });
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
        total: move <= 2 ? 2 : move <= 5 ? 3 : 4,
        left: 2,
        part: 1,
        move,
        cutIn: "none",
      }),
    };
    expect(start(state, "", () => 0.98)).toBe(true);
    for (const reel of [0, 1, 2]) expect(settleReel(state, reel)).toBe(true);
    await page.setViewportSize({ width: 320, height: 568 });
    await addSaveInitScript(
      page,
      (saved) => {
        Math.random = () => 0.98;
        if (!localStorage.getItem("melslot.v3"))
          window.testSave.setItem(
            "melslot.v3",
            JSON.stringify({ s: saved, sound: false, levels: {} }),
          );
      },
      state,
    );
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
        window.testSave.setItem(
          "melslot.v3",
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
