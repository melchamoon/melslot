import type { Page } from "@playwright/test";
import type { GameState } from "../src/engine/types.ts";
import { period, stopCount, wrap } from "../src/engine/reels.ts";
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
  return page.evaluate(
    () => JSON.parse(window.testSave.getItem("melslot.v3")!).s,
  );
}

async function sounds(page: Page) {
  return (await playLog(page))
    .map(({ key }) => key)
    .filter((key) =>
      [
        "reelStop",
        "cherry",
        "session",
        "strongSession",
        "bell",
        "melon",
      ].includes(key),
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
      return Array.from(document.querySelectorAll("[data-flashing] .hit-lit"))
        .length;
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

test("未遊技の出目と現行セーブからの復帰で右下がりにセッション目を作らない", async ({
  page,
}) => {
  const idle = {
    grid: "686061798",
    lights: "---------",
    paidAs: [null, null, null],
  };
  expect(await page.evaluate(windows)).toMatchObject(idle);
  await page.reload();
  await readyTakes(page);
  expect(await page.evaluate(windows)).toMatchObject(idle);
  expect(await sounds(page)).toEqual([]);
  await draw(page, "strong");
});

// The left reel is aimed at the BAR above the cherry. From the left, a cherry
// adds the bell in the middle of the right reel, and a strong line two melons.
// From the right, the strong line takes precedence over the lower cherry.
const strong = [
  { grid: "411145667", lights: "------667" },
  { grid: "667594256", lights: "667------" },
];
const cherry = ["646561295", "617544266"].map((grid) => ({
  grid,
  lights: "------2--",
}));
const chance = { grid: "145667594", lights: "---667---" };
for (const [role, title, boards, pay, sound] of [
  ["cherry", "通常チェリー", cherry, 2, "cherry"],
  ["strong", "強セッション目", strong, 1, "strongSession"],
  ["chance", "弱セッション目", [chance, chance], 1, "session"],
] as const) {
  for (const resume of [false, true]) {
    const { grid, lights } = boards[Number(resume)];
    const how = resume ? "逆押し・第2停止で再読込" : "順押し";
    test(
      title + "の出目・点灯・配当・音が単独で一致する（" + how + "）",
      async ({ page }) => {
        await draw(page, role);
        const order = resume ? [2, 1, 0] : [0, 1, 2];
        const times = resume ? [262.5, 337.5, 375] : [375, 1087.5, 1762.5];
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
        if (role === "cherry") {
          expect(read.names[6]).toBe("チェリー");
          expect(read.names[5]).toBe(resume ? "スイカ" : "ベル");
        } else {
          if (role === "strong" && resume)
            expect(read.names[6]).toBe("チェリー");
          else expect(read.names).not.toContain("チェリー");
          const first = lights.search(/\d/);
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
          await page.reload();
          await readyTakes(page);
          expect(await page.evaluate(windows)).toEqual(read);
          await expect(page.locator("[data-flashing] .hit-lit")).toHaveCount(0);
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

test("スイカ取りこぼしの旧停止時刻で上段ベルを見せず、別役も支払わない", async ({
  page,
}) => {
  await draw(page, "melon");
  for (const [i, time] of [487.5, 825, 1462.5].entries())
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
});

for (const [label, from, rows] of [
  ["右上がり", [0, 0, 0], [2, 1, 0]],
  ["下段", [0, 4, 0], [2, 2, 2]],
  ["右下がり", [1, 0, 0], [0, 1, 2]],
] as const) {
  test(
    "強セッション目の" + label + "だけを点灯し、復元しても1枚",
    async ({ page }) => {
      await draw(page, "strong");
      const start = (await saved(page)).positions;
      for (const i of [0, 1, 2])
        await brake(page, i, (wrap(start[i] - from[i]) * period) / stopCount);
      const result = await page.evaluate(windows);
      const lit = result.lights
        .split("")
        .flatMap((id, n) => (id === "-" ? [] : [[n, id]]));
      expect(lit).toEqual(
        rows
          .map((row, i) => [row * 3 + i, i === 2 ? "7" : "6"])
          .sort((a, b) => Number(a[0]) - Number(b[0])),
      );
      expect(await saved(page)).toMatchObject({ lastRole: "strong", pay: 1 });
      await page.reload();
      expect(await page.evaluate(windows)).toEqual(result);
    },
  );
}

test("右下の代用赤7もスイカ入賞として5枚払い出し、点灯と入賞音が一致する", async ({
  page,
}) => {
  await draw(page, "melon");
  expect(await brake(page, 0, 0)).toBe(0);
  expect(await brake(page, 1, 75)).toBe(0);
  expect(await brake(page, 2, 712.5)).toBe(3);
  expect(await page.evaluate(windows)).toMatchObject({
    grid: "410147660",
    lights: "4---4---0",
    paidAs: ["melon", "melon", "melon"],
  });
  expect(await saved(page)).toMatchObject({
    lastRole: "melon",
    positions: [4, 14, 7],
    games: 1,
    coins: 502,
    pay: 5,
    totalOut: 5,
  });
  expect(await sounds(page)).toEqual([
    "reelStop",
    "reelStop",
    "reelStop",
    "melon",
  ]);
  await page.reload();
  await readyTakes(page);
  await expect(page.locator("[data-flashing] .hit-lit")).toHaveCount(0);
  expect(await saved(page)).toMatchObject({
    positions: [4, 14, 7],
    lastRole: "melon",
    totalOut: 5,
  });
});
