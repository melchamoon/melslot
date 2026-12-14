import type { Page } from "@playwright/test";
import { describe } from "../src/debug/draw-plans.ts";
import { initial } from "../src/engine/game.ts";
import type { Snapshot } from "../src/engine/types.ts";
import { forceDetails, openDebug, selectFlag } from "./debug.ts";
import { test, expect } from "./fixtures.ts";

const read = (page: Page): Promise<Snapshot> =>
  page.evaluate(() => JSON.parse(localStorage.getItem("melslot.v1")!));
async function stop(page: Page, order = "123") {
  for (const key of order) await page.keyboard.press(key);
}
async function prepare(page: Page) {
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.goto("/");
  await page.click("#menu");
  await page.selectOption("#moviesMode", "off");
  await page.click("#ok");
}

test("320pxのST詳細で色に合う長さを表示し、失敗時は虹を外してVなら虹に固定", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await prepare(page);
  await selectFlag(page, "hold");
  await page.check("#useDetails");
  const peak = page.locator("#draw-holdPeak");
  const total = page.locator("#draw-holdTotal");
  await expect(peak.locator("option")).toHaveText([
    "自動",
    "青",
    "黄",
    "緑",
    "赤",
    "虹（当選確定）",
  ]);
  await total.selectOption("5");
  await page.selectOption("#draw-holdLeft", "4");
  const left = page.locator("#draw-holdLeft");
  for (const n of [1, 2, 3, 4, 5]) {
    await peak.selectOption(String(n));
    await expect(total.locator("option")).toHaveText([String(n + 1) + " G"]);
    await expect(left).toHaveValue(String(n + 1));
    await expect(left.locator("option")).toHaveText(
      Array.from(
        { length: n === 5 ? 4 : n + 1 },
        (_, i) => String(n + 1 - i) + " G",
      ),
    );
  }
  await page.selectOption("#draw-holdLeft", "3");
  const cut = page.locator("#draw-holdCut");
  await expect(cut.locator("option")).toHaveText([
    "自動",
    "なし",
    "通常",
    "赤",
  ]);
  await cut.selectOption("red");
  await page.selectOption("#draw-hold", "");
  await expect(peak.locator("option")).toHaveText([
    "自動",
    "青",
    "黄",
    "緑",
    "赤",
  ]);
  await expect(peak).toHaveValue("auto");
  await expect(cut).toHaveValue("red");
  await peak.selectOption("4");
  await page.selectOption("#draw-hold", "judge");
  await expect(peak).toHaveValue("4");
  await page.selectOption("#draw-story", "unison");
  await page.selectOption("#draw-holdV", "on");
  await expect(peak).toBeDisabled();
  await expect(peak).toHaveValue("5");
  await expect(peak.locator("option")).toHaveText(["虹（V確定）"]);
  expect(
    await page
      .locator("#drawFields")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  await page.click("#queueFlag");
  await page.reload();
  await openDebug(page, "draw");
  await expect(peak).toBeDisabled();
  await expect(cut).toHaveValue("red");
  await expect(page.locator("#drawSummary")).toHaveText(
    /^最終色 虹（V確定） ・ 最終カットイン 赤/,
  );
  await page.click("#debugClose");
  await page.click("#lowerPanel");
  await stop(page);
  expect((await read(page)).s.hold).toMatchObject({
    story: "unison",
    guaranteed: true,
    cut: "red",
    peak: 5,
    total: 6,
    left: 6,
  });
});

test("虹を指定すれば青から5色が順に点灯。途中の保存・最終停止からの復帰でも虹を失わない", async ({
  page,
}) => {
  await prepare(page);
  await forceDetails(page, "hold", {
    phase: "st",
    story: "answer",
    hold: "judge",
    holdPeak: "5",
  });
  await page.click("#lowerPanel");
  await stop(page, "3");
  await page.reload();
  await stop(page, "12");
  const settled = await read(page);
  expect(settled.s.hold).toMatchObject({
    peak: 5,
    total: 6,
    left: 6,
    story: "answer",
  });
  expect(settled.s.hold?.guaranteed).toBeUndefined();
  expect(settled.debug?.force).toBe("");
  const lcd = page.locator(".lcd");
  for (const level of ["1", "2", "3", "4", "5"]) {
    await page.click("#lowerPanel");
    await expect(lcd).toHaveAttribute("data-st-level", level);
    await expect(page.locator("#stStory")).toHaveAttribute("data-step", level);
    await stop(page, "2");
    await expect(page.locator(".st-last-cut")).toHaveCount(0);
    if (level === "5") {
      await page.reload();
      await expect(lcd).toHaveAttribute("data-st-level", level);
    }
    await stop(page, "31");
    await expect(lcd).toHaveAttribute("data-st-level", level);
  }
  await page.reload();
  await expect(lcd).toHaveAttribute("data-st-level", "5");
  await expect(page.locator("#stStory")).toHaveAttribute("data-step", "5");
  expect((await read(page)).s).toMatchObject({
    hold: { total: 6, left: 1 },
    verdict: null,
  });
  await page.click("#lowerPanel");
  await expect(page.locator("#stStory")).toHaveAttribute("data-step", "final");
  await expect(lcd).toHaveAttribute("data-st-level", "5");
  await stop(page);
  await page.reload();
  await expect(lcd).toHaveAttribute("data-st-level", "5");
  await expect(page.locator("#stStory")).toHaveAttribute(
    "data-step",
    "suspense",
  );
  expect((await read(page)).s.verdict).toMatchObject({
    won: true,
    kind: "judge",
  });
  await page.click("#lowerPanel");
  await expect(lcd).not.toHaveAttribute("data-st-level", /.+/);
});

test("虹を途中から指定しても必ず赤を遊び、虹と決着をそれぞれ1G消化", async ({
  page,
}) => {
  await prepare(page);
  await forceDetails(page, "hold", {
    phase: "main",
    hold: "judge",
    story: "count",
    holdPeak: "5",
    holdLeft: "3",
  });
  await page.click("#lowerPanel");
  await stop(page);
  expect((await read(page)).s.hold).toMatchObject({
    total: 6,
    left: 3,
    peak: 5,
  });
  for (const [step, level] of [
    ["4", "4"],
    ["5", "5"],
    ["final", "5"],
  ]) {
    await page.click("#lowerPanel");
    await expect(page.locator("#stStory")).toHaveAttribute("data-step", step);
    await expect(page.locator(".lcd")).toHaveAttribute("data-st-level", level);
    await stop(page);
    const result = (await read(page)).s.verdict;
    if (step === "final")
      expect(result).toMatchObject({ won: true, kind: "judge" });
    else expect(result).toBeNull();
  }
});

for (const [label, peak, oldTotal, expected, v] of [
  ["赤", "4", "2", "5", "off"],
  ["虹", "5", "3", "6", "off"],
  ["V", "5", "2", "6", "on"],
] as const) {
  test(
    "旧版の短い" + label + "予約は青から順番に進む長さへ読み替える",
    async ({ page }) => {
      const details = describe("hold", {
        phase: "main",
        story: "unison",
        hold: "judge",
        holdV: v,
        holdPeak: peak,
        holdCut: "red",
      }).data;
      const saved = {
        s: { ...initial(), moviesMode: "off" },
        sound: false,
        levels: {},
        debug: {
          force: "hold",
          details: { ...details, holdTotal: oldTotal, holdLeft: "1" },
        },
      };
      await page.addInitScript((preset) => {
        Math.random = () => 0.98;
        if (!localStorage.getItem("melslot.v1"))
          localStorage.setItem("melslot.v1", JSON.stringify(preset));
      }, saved);
      await page.setViewportSize({ width: 320, height: 568 });
      await page.goto("/");
      await openDebug(page, "draw");
      await expect(page.locator("#draw-holdTotal")).toHaveValue(expected);
      await expect(page.locator("#draw-holdLeft")).toHaveValue(expected);
      await expect(page.locator("#draw-holdPeak")).toHaveValue(peak);
      await expect(page.locator("#draw-holdCut")).toHaveValue("red");
      await page.click("#debugClose");
      await page.click("#lowerPanel");
      await stop(page);
      const h = (await read(page)).s.hold;
      expect(h).toMatchObject({
        peak: Number(peak),
        total: Number(expected),
        left: Number(expected),
        cut: "red",
      });
      expect(!!h?.guaranteed).toBe(v === "on");
      await page.click("#lowerPanel");
      await expect(page.locator("#stStory")).toHaveAttribute("data-step", "1");
      await expect(page.locator(".lcd")).toHaveAttribute("data-st-level", "1");
    },
  );
}

test("本番には最終色の選択欄を出さず、ローカルの未使用の虹指定を読み込まない", async ({
  page,
}) => {
  const details = describe("hold", {
    phase: "main",
    holdPeak: "5",
    holdCut: "red",
  }).data;
  await page.addInitScript(
    (preset) => {
      if (!localStorage.getItem("melslot.v1"))
        localStorage.setItem("melslot.v1", JSON.stringify(preset));
      Math.random = () => 0.98;
    },
    {
      s: initial(),
      sound: false,
      levels: {},
      debug: { force: "hold", details },
    },
  );
  await page.goto(
    "http://127.0.0.1:4374/?debug=1&force=hold&holdPeak=5&holdCut=red",
  );
  await expect(
    page.locator("#debugToggle, #debugPanel, #draw-holdPeak, #draw-holdCut"),
  ).toHaveCount(0);
  await page.click("#lowerPanel");
  const saved = await read(page);
  expect(saved.debug).toBeUndefined();
  expect(saved.s.spin?.forced).toBe(false);
  await stop(page);
  expect((await read(page)).s.hold).toBeNull();
});
