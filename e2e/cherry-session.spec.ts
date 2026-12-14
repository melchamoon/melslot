import type { Page } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import { forceNext } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { observeTakes, playLog, readyTakes } from "./takes.ts";

// Read the physical windows, not the payout table or the engine's win mask.
// A fourth cell outside the glass belongs to the brake animation.
function windows() {
  const reels = Array.from(document.querySelectorAll(".reel .strip"));
  const cells = [0, 1, 2].flatMap((row) =>
    reels.map((strip) => strip.children[row]),
  );
  const symbols = cells.map((cell) => cell.getAttribute("data-symbol"));
  const pattern = (selector: string) =>
    cells
      .map((cell, i) => (cell.matches(selector) ? symbols[i] : "-"))
      .join("");
  return {
    grid: symbols.join(""),
    lights: pattern(".hit-lit"),
    names: cells.map((cell) => cell.querySelector("img")?.alt),
    paidAs: reels.map((strip) => strip.getAttribute("data-payline")),
  };
}

async function saved(page: Page): Promise<GameState> {
  return page.evaluate(() => JSON.parse(localStorage.getItem("melslot.v1")!).s);
}

async function legacySave(page: Page, state: GameState) {
  await page.evaluate(
    (s) =>
      localStorage.setItem(
        "melslot.v1",
        JSON.stringify({ s, sound: true, levels: {} }),
      ),
    state,
  );
}

async function sounds(page: Page) {
  return (await playLog(page))
    .map(({ key }) => key)
    .filter((key) =>
      ["reelStop", "cherry", "session", "bell", "melon"].includes(key),
    );
}

// Seek the visible strip and tap it within the same task. Do not let a
// slow render move the target, or ideal-stop mode conceal a false line.
function brake(page: Page, reel: number, elapsed: number) {
  return page
    .locator(".reel")
    .nth(reel)
    .evaluate((node, at) => {
      const motion = node.firstElementChild!.getAnimations()[0];
      if (!motion || !(node instanceof HTMLElement))
        throw Error("Stopped reel");
      motion.pause();
      motion.currentTime = at;
      node.click();
      return Array.from(document.querySelectorAll(".payline-beam")).length;
    }, elapsed);
}

test.use({ reducedMotion: "no-preference" });
test.beforeEach(async ({ page }) => {
  await observeTakes(page);
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.goto("/");
  await readyTakes(page);
});

async function draw(page: Page, role: string) {
  await forceNext(page, role);
  await page.click("#lowerPanel");
  await expect(page.locator(".spinning")).toHaveCount(3);
  expect(await saved(page)).toMatchObject({
    positions: [6, 0, 10],
    coins: 497,
    totalIn: 3,
    totalOut: 0,
    spin: { role, stopped: [] },
  });
}

// Starting at index 10 instead of 11, the right reel reaches each old
// test position one cell earlier. Preserve the original aim for all roles.
const right = (oldMs: number) => oldMs - 750 / 20;

test("未遊技の出目と旧版からの復帰で右下がりにセッション目を作らない", async ({
  page,
}) => {
  const idle = {
    grid: "686061798",
    lights: "---------",
    paidAs: [null, null, null],
  };
  expect(await page.evaluate(windows)).toMatchObject(idle);
  const old = initial();
  old.positions[2] = 11;
  old.centers[2] = 8;
  await legacySave(page, old);
  await page.reload();
  await readyTakes(page);
  expect(await page.evaluate(windows)).toMatchObject(idle);
  expect(await sounds(page)).toEqual([]);
  await draw(page, "strong");
});

// All three reels are aimed at the old ambiguous [16, 11, 3] detent.
// The visible cells in the report were 667 / 594 / 256. No symbol should
// imply a second win, even if the middle and right are already at rest.
for (const [role, title, grid, lights, pay, sound] of [
  ["cherry", "通常チェリー", "646561290", "------2--", 2, "cherry"],
  ["strong", "強セッション目", "667994756", "667------", 1, "session"],
  ["chance", "弱セッション目", "185667594", "---667---", 1, "session"],
] as const) {
  for (const resume of [false, true]) {
    const how = resume ? "逆押し・第2停止で再読込" : "順押し";
    test(
      title + "の出目・点灯・配当・音が単独で一致する（" + how + "）",
      async ({ page }) => {
        await draw(page, role);
        const order = resume ? [2, 1, 0] : [0, 1, 2];
        const times = resume
          ? [right(318.75), 356.25, 393.75]
          : [393.75, 1106.25, right(1818.75)];
        for (const i of [0, 1]) {
          expect(await brake(page, order[i], times[i])).toBe(0);
          await expect(page.locator(".hit-lit")).toHaveCount(0);
          expect(await sounds(page)).toEqual(Array(i + 1).fill("reelStop"));
        }
        if (resume) {
          await page.reload();
          await readyTakes(page);
          expect(await saved(page)).toMatchObject({
            spin: { role, stopped: [2, 1] },
            pay: 0,
            coins: 497,
          });
          expect(await sounds(page)).toEqual([]);
        }
        expect(await brake(page, order[2], times[2])).toBe(pay === 2 ? 1 : 3);
        const read = await page.evaluate(windows);
        expect(read).toMatchObject({
          grid,
          lights,
          paidAs: [role, role, role],
        });
        if (role === "cherry") expect(read.names[6]).toBe("チェリー");
        else {
          expect(read.names).not.toContain("チェリー");
          const first = role === "strong" ? 0 : 3;
          expect(read.names.slice(first, first + 3)).toEqual([
            "リプレイ",
            "リプレイ",
            "セッション柄",
          ]);
        }
        const s = await saved(page);
        expect(s).toMatchObject({
          lastRole: role,
          spin: null,
          games: 1,
          pay,
          replay: false,
          coins: 497 + pay,
          totalIn: 3,
          totalOut: pay,
        });
        expect(s.meters[s.setting]).toMatchObject({
          cherry: Number(role === "cherry"),
          chance: Number(role === "chance"),
          strong: Number(role === "strong"),
          games: 1,
          paid: pay,
          spent: 3,
        });
        await expect(page.locator("#pay")).toHaveText(String(pay));
        await expect(page.locator("#coins")).toHaveText(String(497 + pay));
        expect(await sounds(page)).toEqual([
          ...Array(resume ? 1 : 3).fill("reelStop"),
          sound,
        ]);
        if (resume) {
          if (role === "strong") {
            // The old settled save shows the reported cherry below the BAR.
            // Re-seat the left reel without re-paying or replaying the award.
            s.positions[0] = 16;
            s.centers[0] = 5;
            await legacySave(page, s);
          }
          await page.reload();
          await readyTakes(page);
          expect(await page.evaluate(windows)).toEqual(read);
          await expect(page.locator(".payline-beam")).toHaveCount(0);
          expect(await sounds(page)).toEqual([]);
          expect(await saved(page)).toMatchObject({
            games: 1,
            totalOut: pay,
            coins: 497 + pay,
          });
        }
      },
    );
  }
}

for (const [oldLine, times] of [
  ["上段ベル", [506.25, 843.75, right(1518.75)]],
  ["下段リプレイ・リプレイ・セッション柄", [18.75, 93.75, right(768.75)]],
] as const) {
  test(
    "スイカ取りこぼしの旧停止時刻で" + oldLine + "を見せず、別役も支払わない",
    async ({ page }) => {
      await draw(page, "melon");
      for (const [i, time] of times.entries())
        expect(await brake(page, i, time)).toBe(0);
      const { grid, lights, paidAs } = await page.evaluate(windows);
      expect(grid).toHaveLength(9);
      for (const line of ["012", "345", "678", "048", "642"]) {
        const symbols = line
          .split("")
          .map((i) => grid[Number(i)])
          .join("");
        expect(symbols, grid).not.toMatch(/^(111|444|666|667)$/);
      }
      expect(lights).toBe("---------");
      expect(paidAs).toEqual([null, null, null]);
      expect(await saved(page)).toMatchObject({
        lastRole: "miss",
        games: 1,
        spin: null,
        coins: 497,
        pay: 0,
        totalOut: 0,
        replay: false,
      });
      expect(await sounds(page)).toEqual(["reelStop", "reelStop", "reelStop"]);
    },
  );
}
