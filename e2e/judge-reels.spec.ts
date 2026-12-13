import type { Page } from "@playwright/test";
import type { GameState, JudgeKind } from "../src/engine/types.ts";
import { acceptAward } from "./award-controls.ts";
import { forceDetails } from "./debug.ts";
import { test, expect } from "./fixtures.ts";

function saved(page: Page): Promise<GameState> {
  return page.evaluate(() => JSON.parse(localStorage.getItem("melslot.v1")!).s);
}

async function stopAll(page: Page) {
  for (const key of "312") await page.keyboard.press(key);
}

async function ready(page: Page, kind: JudgeKind) {
  const now = Date.UTC(2026, 1, 1);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() => {
    Math.random = () => 0.945;
  });
  await page.goto("/");
  await forceDetails(page, "judge", { kind });
  await page.click("#lowerPanel");
  await stopAll(page);
  await acceptAward(page, "paused");
  const win = await saved(page);
  expect(win.bonusNotice?.kind).toBe("judge");
  expect(win.judge?.kind).toBeUndefined();
  await stopAll(page);
  await page.click("#lowerPanel");
  await expect(page.locator("#judgeView")).toHaveAttribute("data-step", "live");
  await expect(page.locator("#encoreStart, #bonusStart")).toHaveCount(0);
  await stopAll(page);
  await expect(page.locator("#judgeView")).toHaveAttribute(
    "data-step",
    "ready",
  );
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "judge",
  );
  const before = await saved(page);
  expect(before.judge?.kind).toBeUndefined();
  expect(before.spin).toBeNull();
  expect(before.games).toBe(3);
  return before;
}

function budget(s: GameState) {
  return [s.games, s.totalIn, s.totalOut, s.coins, s.bet, s.replay];
}

async function windows(page: Page) {
  return page
    .locator(".reel")
    .evaluateAll((reels) =>
      reels.map((reel) =>
        Array.from(reel.querySelectorAll<HTMLElement>(".cell")).flatMap(
          (cell, i) =>
            cell.classList.contains("hit-lit")
              ? [[i - 1, Number(cell.dataset.symbol)]]
              : [],
        ),
      ),
    );
}

for (const [kind, landing, line] of [
  ["bonus", 1300, [[[0, 0]], [[0, 0]], [[0, 0]]]],
  [
    "double",
    1650,
    [
      [
        [-1, 0],
        [1, 0],
      ],
      [[0, 0]],
      [
        [-1, 0],
        [1, 0],
      ],
    ],
  ],
  ["blue", 3250, [[[0, 3]], [[0, 3]], [[0, 3]]]],
] as const) {
  test(
    kind +
      "の判明レバーは無賭けで1回。逆回転後に実リールだけが7揃い、復元後の次レバーで進行",
    async ({ page }) => {
      const before = await ready(page, kind);
      await page.click("#lowerPanel");
      const frame = page.locator(".frame");
      const view = page.locator("#judgeView");
      await expect(frame).toHaveAttribute("data-reveal", "align");
      await expect(view).toHaveAttribute("data-step", "align");
      await expect(
        page.locator(".light-guide, .frame[data-seven], #judgeView[data-kind]"),
      ).toHaveCount(0);
      const entered = await saved(page);
      expect(entered.judge).toMatchObject({ step: "seven", kind });
      expect(entered.spin).toBeNull();
      expect(budget(entered)).toEqual(budget(before));
      const moves = await page.locator(".reel .strip").evaluateAll((strips) =>
        strips.map((strip) => ({
          cells: strip.children.length,
          time: strip.getAnimations()[0]?.effect?.getTiming().duration,
        })),
      );
      expect(moves).toHaveLength(3);
      for (const { cells, time } of moves) {
        expect(cells).toBeGreaterThanOrEqual(24);
        expect(cells).toBeLessThanOrEqual(43);
        expect(time).toBe(landing);
      }
      await page.clock.runFor(landing - 1);
      await page.keyboard.press("Space");
      await stopAll(page);
      await expect(frame).toHaveAttribute("data-reveal", "align");
      await expect(page.locator("#lowerPanel")).toBeDisabled();
      await expect(page.locator(".stops button:disabled")).toHaveCount(3);
      await page.clock.runFor(1);
      await expect(frame).toHaveAttribute("data-reveal", "seven");
      await expect(frame).toHaveAttribute("data-seven", kind);
      await expect(view).toHaveAttribute("data-step", "seven");
      await expect(view).toHaveAttribute("data-kind", kind);
      expect(await windows(page)).toEqual(line);
      await page.clock.runFor(619);
      await expect(page.locator("#lowerPanel")).toBeDisabled();
      await page.clock.runFor(1);
      await expect(page.locator("#lowerPanel")).toBeEnabled();
      expect(await saved(page)).toEqual(entered);
      await page.reload();
      await expect(
        page.locator(".frame[data-reveal], .light-guide, .spinning"),
      ).toHaveCount(0);
      await expect(view).toHaveAttribute("data-step", "seven");
      expect(await windows(page)).toEqual(line);
      await page.click("#lowerPanel");
      const next = await saved(page);
      expect(next.totalIn - entered.totalIn).toBe(entered.replay ? 0 : 3);
      expect(next.judge).toBeNull();
      await expect(page.locator(".frame[data-seven]")).toHaveCount(0);
      if (kind !== "bonus")
        await expect(page.locator("#bonusStart")).toHaveCount(0);
      if (kind === "double") {
        expect(next.amount?.kind).toBe("double");
        await expect(page.locator("#amountPush")).toBeVisible();
        await expect(page.getByLabel("中ボタンでPUSH")).toBeEnabled();
        await expect(page.locator(".spinning")).toHaveCount(0);
        await page.click("#amountPush");
        expect((await saved(page)).amount?.value).toBe(10);
        await page.keyboard.press("2");
        expect((await saved(page)).amount?.value).toBe(20);
        expect(budget(await saved(page))).toEqual(budget(next));
      } else {
        expect(next.spin?.stopped).toEqual([]);
        await expect(page.locator(".spinning")).toHaveCount(3);
        if (kind === "blue")
          expect(next.amount).toMatchObject({ kind, step: 1 });
        else expect(next.amount).toBeNull();
      }
      if (kind !== "bonus") {
        // Continue exactly this award. The seeded blue game adds four
        // 50-medal increments and draws a miss on each paid spin.
        for (let n = 0; n < 35 && (await saved(page)).amount; n++) {
          if (kind === "double") await page.keyboard.press("Space");
          else {
            if (!(await saved(page)).spin) await page.click("#lowerPanel");
            await stopAll(page);
          }
        }
        expect((await saved(page)).amountResult?.kind).toBe(kind);
        await expect(page.locator("#bonusStart")).toHaveCount(0);
        await page.click("#lowerPanel");
      }
      await expect(page.getByLabel("中リール停止")).toBeEnabled();
      await expect(page.locator("#bonusStart")).toHaveAttribute(
        "data-kind",
        kind,
      );
      await expect(page.locator(".spinning")).toHaveCount(3);
      await page.reload();
      await expect(page.locator("#bonusStart")).toHaveCount(0);
    },
  );
}

test("青7の逆回転中に再読込しても再抽選や再始動をせず、保存した横一線へ戻す", async ({
  page,
}) => {
  await ready(page, "blue");
  await page.reload();
  await page.keyboard.press("Space");
  await page.clock.runFor(550);
  const savedSpin = await saved(page);
  expect(savedSpin.judge).toMatchObject({ step: "seven", kind: "blue" });
  await page.reload();
  await expect(page.locator(".frame[data-reveal], .spinning")).toHaveCount(0);
  await expect(page.locator(".frame")).toHaveAttribute("data-seven", "blue");
  expect(await windows(page)).toEqual([[[0, 3]], [[0, 3]], [[0, 3]]]);
  await page.clock.runFor(4000);
  expect(await saved(page)).toEqual(savedSpin);
  await expect(page.locator("#lowerPanel")).toBeEnabled();
});
