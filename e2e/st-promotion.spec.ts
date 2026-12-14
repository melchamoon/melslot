import type { Page } from "@playwright/test";
import { initial, start } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import { finishReveal } from "./award-controls.ts";
import { expect, test } from "./fixtures.ts";
import { observeTakes, playLog, readyTakes } from "./takes.ts";

const saved = (page: Page): Promise<GameState> =>
  page.evaluate(() => JSON.parse(localStorage.getItem("melslot.v2")!).s);
async function accents(page: Page) {
  return (await playLog(page))
    .map(({ key }) => key)
    .filter((key) =>
      ["session", "buildUp", "normalCut", "hotCut"].includes(key),
    );
}

async function prepare(page: Page, s: GameState) {
  await observeTakes(page);
  await page.addInitScript((state) => {
    Math.random = () => 0.98;
    if (!localStorage.getItem("melslot.v2"))
      localStorage.setItem(
        "melslot.v2",
        JSON.stringify({ s: state, sound: true, levels: {} }),
      );
  }, s);
  const epoch = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: epoch });
  await page.clock.pauseAt(epoch + 60000);
  await page.goto("/");
  await readyTakes(page);
}
async function pinCut(page: Page) {
  // Keep the instant of the flash observable even on a heavily loaded worker.
  await page.addStyleTag({
    content: ".st-moment,.st-last-cut {animation-play-state:paused !important}",
  });
}

async function turn(page: Page, roll: number) {
  // Use one real, unforced draw. Restore non-winning spins before the next lever.
  await page.evaluate((value) => {
    Math.random = () => value;
  }, roll);
  await page.keyboard.press("Space");
  await page.evaluate(() => {
    Math.random = () => 0.98;
  });
}
async function halt(page: Page, order = "312") {
  for (const key of order) await page.keyboard.press(key);
}

for (const [phase, role, peak, draw, roll] of [
  // A colour fraction of .9 inside the winning cell selects the rainbow.
  ["st", "replay", 5, 0.0500225, 0.98],
  ["intro", "middleCherry", 5, 0.100029, 0.00001],
  ["main", "strong", 4, 0.10002, 0.001],
] as const) {
  test(
    phase + "の" + role + "当選後は各色を1Gずつ通り、決着の1Gを別に遊ぶ",
    async ({ page }) => {
      const upFront = role === "replay";
      const s: GameState = {
        ...initial(),
        mode: "rush",
        phase,
        games: 80,
        at: 1,
        left: 4,
        track: "drum",
      };
      // The same unforced replay can win on entry or leave a two-turn
      // losing ticket. The latter can still win on its original closing lever.
      expect(start(s, "", () => draw)).toBe(true);
      expect(s.spin).toMatchObject({
        role: "replay",
        forced: false,
        rush: {
          hold: upFront
            ? { total: 6, peak: 5, right: { floor: "bonus" } }
            : { total: 2, left: 2, peak: 1, onWin: peak, cutRoll: 66 },
        },
      });
      await prepare(page, s);
      await halt(page);
      const first = await saved(page);
      expect(first.hold?.guaranteed).toBeUndefined();
      expect(first.replay).toBe(true);
      expect(!!first.hold?.right).toBe(upFront);
      const stage = page.locator("#stStory");
      const lcd = page.locator(".lcd");
      const last = peak + 1;
      for (let n = 1; n <= last; n++) {
        const closing = n === last;
        const rewrite = !upFront && n === 2;
        const prior = await accents(page);
        if (n >= 5) await pinCut(page);
        await turn(page, rewrite ? roll : 0.98);
        if (n === 1) await finishReveal(page, "paused");
        await expect(stage).toHaveAttribute(
          "data-step",
          closing ? "final" : String(n),
        );
        await expect(lcd).toHaveAttribute(
          "data-st-level",
          String(Math.min(n, peak)),
        );
        await expect(stage).not.toHaveAttribute("data-v", "");
        await expect(
          page.locator(".st-last-cut,#suspense:visible"),
        ).toHaveCount(0);
        expect((await accents(page)).slice(prior.length)).toEqual([
          closing ? "buildUp" : n === 5 ? "hotCut" : "session",
        ]);
        const spinning = await saved(page);
        expect(spinning.spin?.forced).toBe(false);
        expect(!!spinning.spin?.rush?.final).toBe(closing);
        if (rewrite) {
          expect(spinning.spin?.role).toBe(role);
          expect(spinning.spin?.rush?.hold).toMatchObject({
            total: last,
            left: last - n,
            peak,
          });
        }
        if (n === 5 && !closing) {
          await expect(stage.locator(".st-moment")).toHaveAttribute(
            "data-light",
            "prism",
          );
          await expect(stage.locator(":scope > img.ready")).toHaveAttribute(
            "src",
            /\/st-(?:count|answer|unison)\.jpg$/,
          );
        }
        await halt(page, "3");
        if (!closing) await expect(page.locator(".st-last-cut")).toHaveCount(0);
        if (n === 5 && !closing) {
          await expect(stage.locator(".st-moment")).toHaveAttribute(
            "data-light",
            "prism",
          );
          await expect(stage.locator(".st-glance")).toHaveCount(0);
          expect((await accents(page)).slice(prior.length)).toEqual(["hotCut"]);
        }
        if (closing && !upFront && peak === 5) {
          // The rainbow has already confirmed the win, so no cut follows.
          await expect(stage.locator(".st-last-cut")).toHaveCount(0);
          expect((await accents(page)).slice(prior.length)).toEqual([
            "buildUp",
          ]);
        } else if (closing && !upFront) {
          await expect(stage.locator(".st-last-cut")).toHaveAttribute(
            "data-cut",
            "red",
          );
          expect((await accents(page)).slice(prior.length)).toEqual([
            "buildUp",
            "hotCut",
          ]);
        }
        if (rewrite || (!closing && n === 5)) {
          const before = await saved(page);
          await page.reload();
          await readyTakes(page);
          expect(await accents(page)).toEqual([]);
          await expect(stage).toHaveAttribute("data-step", String(n));
          await expect(lcd).toHaveAttribute("data-st-level", String(n));
          await expect(page.locator(".spinning")).toHaveCount(2);
          const restored = await saved(page);
          expect(restored.spin).toEqual(before.spin);
          expect(restored.hold).toEqual(before.hold);
          expect(restored.totalIn).toBe(before.totalIn);
        }
        await halt(page, "12");
        if (n === 5 && !closing) expect(await accents(page)).toEqual([]);
        const result = await saved(page);
        expect(result.games).toBe(first.games + n);
        expect(result.totalIn).toBe(
          first.totalIn + (n - Number(first.replay)) * 3,
        );
        if (!closing) {
          expect(result.left).toBe(first.left);
          expect(result.verdict).toBeNull();
          if (n > 1 || upFront)
            expect(result.hold).toMatchObject({
              total: last,
              left: last - n,
              peak,
            });
          await expect(stage).toHaveAttribute("data-step", String(n));
        } else {
          await expect(stage).toHaveAttribute("data-step", "suspense");
          expect(result.verdict).toMatchObject({ won: true, kind: "judge" });
        }
        await expect(lcd).toHaveAttribute(
          "data-st-level",
          String(Math.min(n, peak)),
        );
      }
    },
  );
}
