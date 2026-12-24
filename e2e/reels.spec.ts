import { addSaveInitScript } from "./save-script.ts";
import { aimReel, stopReelAt } from "./aim-reel.ts";
import {
  bonusLanding,
  flowerLanding,
  plateEnd,
  lightSpan,
  releaseSpan,
} from "./reveal-times.ts";
import { expectFlowerTravel } from "./flower-travel.ts";
import { finishReveal } from "./award-controls.ts";
import type { Page } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import { period, stopCount, wrap } from "../src/engine/reels.ts";
import type { GameState } from "../src/engine/types.ts";
import { forceNext } from "./debug.ts";
import { test, expect } from "./fixtures.ts";

test("第3停止まで回転中の図柄を下に送りながら止め、操作時点で精算する", async ({
  page,
}) => {
  await page.goto("/");
  await forceNext(page, "common");
  await page.click("#lowerPanel");
  const positions = await page.locator(".reel").evaluateAll(
    (reels, { cycle, slots }) =>
      reels.map((reel, i) => {
        if (!(reel instanceof HTMLDivElement)) throw Error("Missing reel");
        const bounds = reel.getBoundingClientRect();
        const visible = () =>
          [...reel.firstElementChild!.children]
            .map((cell) => {
              const { top, bottom } = cell.getBoundingClientRect();
              return { id: cell.getAttribute("data-symbol"), top, bottom };
            })
            .filter(
              (cell) => cell.bottom > bounds.top && cell.top < bounds.bottom,
            )
            .sort((a, b) => a.top - b.top);
        const spin = reel.firstElementChild!.getAnimations()[0];
        spin.pause();
        spin.currentTime = ([6, 7, 12][i] + 0.41) * (cycle / slots);
        const before = visible();
        reel.click();
        const strip = reel.firstElementChild!;
        const landing = strip
          .getAnimations()
          .find((a) => a.id === "reel-landing")!;
        landing.pause();
        landing.currentTime = 0;
        const after = visible();
        const top = () => strip.getBoundingClientRect().top;
        const start = top();
        landing.currentTime = Number(landing.effect!.getTiming().duration) / 2;
        const middle = top();
        landing.finish();
        return {
          before,
          after,
          travel: [middle - start, top() - middle],
          resting: strip.children[1].getAttribute("data-symbol"),
        };
      }),
    { cycle: period, slots: stopCount },
  );
  for (const { before, after, travel } of positions) {
    expect(after.map(({ id }) => id)).toEqual(before.map(({ id }) => id));
    for (const distance of travel) expect(distance).toBeGreaterThan(0);
    for (const [i, cell] of before.entries())
      // Cell heights can round to different subpixels across engines.
      expect(Math.abs(after[i].top - cell.top)).toBeLessThan(1);
  }
  const s = await read(page);
  expect(s).toMatchObject({ spin: null, games: 1, pay: 15 });
  expect(positions.map(({ resting }) => resting)).toEqual(
    s.centers.map(String),
  );
  await expect(page.locator(".reel .cell")).toHaveCount(12);
  await page.reload();
  await expect(page.locator(".spinning")).toHaveCount(0);
  expect(await centers(page)).toEqual(s.centers.map(String));
});

test("通常時は待機・回転・各停止で暗い背面と均等なリール間隔を保つ", async ({
  page,
}, info) => {
  await page.goto("/");
  const wheels = page.locator("#reels");
  const check = async () => {
    // A landed reel drops the spare cells of its strip a moment later. Find
    // and read the cells in one task: a removed one has no style at all.
    const { reels, backdrops, papers } = await wheels.evaluate((el) => ({
      reels: Array.from(el.querySelectorAll(".reel"), (reel) => {
        const { left, right, width } = reel.getBoundingClientRect();
        return { left, right, width };
      }),
      backdrops: Array.from(el.querySelectorAll(".reel"), (reel) => [
        getComputedStyle(reel).backgroundImage,
        getComputedStyle(reel, "::after").content,
      ]),
      papers: [
        ...new Set(
          Array.from(el.querySelectorAll(".cell"), (cell) => {
            const { backgroundColor, backgroundImage } = getComputedStyle(cell);
            return backgroundColor + " " + backgroundImage;
          }),
        ),
      ],
    }));
    const [leftReel, centerReel, rightReel] = reels;
    const gap = centerReel.left - leftReel.right;
    expect(gap).toBeGreaterThan(centerReel.width / 10);
    expect(rightReel.left - centerReel.right).toBeCloseTo(gap, 1);
    expect(backdrops).toEqual(
      Array(3).fill([
        expect.stringMatching(
          /linear-gradient\(rgb\(18, 19, 33\).*rgb\(33, 34, 48\)/,
        ),
        "none",
      ]),
    );
    expect(papers).toEqual(["rgba(0, 0, 0, 0) none"]);
  };
  await check();
  await wheels.screenshot({ path: info.outputPath("idle.png") });
  await forceNext(page, "miss");
  await page.click("#lowerPanel");
  await check();
  for (const key of "123") {
    await page.keyboard.press(key);
    await check();
  }
});

test("小役専用の発光・狙え表示はなく、全役で通常速度を保つ", async ({
  page,
}, info) => {
  await page.addInitScript(() => {
    Math.random = () => 0.95;
  });
  await page.goto("/");
  const lcd = page.locator(".lcd");
  for (const role of [
    "miss",
    "cherry",
    "melon",
    "bell",
    "replay",
    "chance",
    "strong",
  ]) {
    await forceNext(page, role);
    await page.click("#lowerPanel");
    await expect(page.locator("#accent")).toHaveCount(0);
    await expect(lcd).not.toContainText(
      /狙え|チェリー|スイカ|ベル|リプレイ|セッション目|BAR/,
    );
    const strips = page.locator(".spinning .strip");
    expect(
      await strips.evaluateAll((els) =>
        els.map((el) => getComputedStyle(el).animationDuration),
      ),
    ).toEqual(["0.75s", "0.75s", "0.75s"]);
    await expect(page.locator(".reel .cell:not([class=cell])")).toHaveCount(0);
    if (role === "cherry")
      await page.screenshot({
        path: "test-results/" + info.project.name + "/regular-spin.png",
      });
    await page.keyboard.press("3");
    if (role === "melon") {
      await page.reload();
      await expect(page.locator("#accent")).toHaveCount(0);
    }
    await page.keyboard.press("2");
    await expect(page.locator(".reel .hit-lit")).toHaveCount(0);
    await page.keyboard.press("1");
    await expect(page.locator("#accent")).toHaveCount(0);
    await expect(lcd).not.toContainText(
      /狙え|チェリー|スイカ|ベル|リプレイ|セッション目|BAR/,
    );
  }
});
async function prepare(page: Page, flag: string, manualBet = false) {
  const epoch = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: epoch });
  await page.clock.pauseAt(epoch + 60_000);
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.goto("/");
  await forceNext(page, flag);
  if (manualBet) await page.keyboard.press("b");
  await page.click("#lowerPanel");
  for (const key of "321") await page.keyboard.press(key);
  await expect(page.locator(".frame[data-reveal], .spinning")).toHaveCount(0);
  const state = await read(page);
  expect(state.games).toBe(1);
  expect(state.spin).toBeNull();
  expect(await centers(page)).toEqual(state.centers.map(String));
  await expect(page.locator(".lcd")).not.toContainText("狙え");
  await expect(page.locator("#suspense")).toBeVisible();
  await expect(
    page.locator(".lcd > video:visible, .light-guide, .hit-lit"),
  ).toHaveCount(0);
  await expect(page.locator("#awardArt")).toBeHidden();
  return state;
}

function read(page: Page): Promise<GameState> {
  return page.evaluate(
    () => JSON.parse(window.testSave.getItem("melslot.v3")!).s,
  );
}
function centers(page: Page) {
  return page
    .locator(".reel .cell:nth-child(2)")
    .evaluateAll((els) => els.map((cell) => cell.getAttribute("data-symbol")));
}

test("セッション突入は次のレバーだけで中段にセッション柄が3つ。MAX BETと途中の停止入力で進まない", async ({
  page,
}, info) => {
  const prior = await prepare(page, "cz", true);
  expect(prior.verdict).toEqual({ won: true, kind: "cz", clip: "session" });
  await page.reload();
  await forceNext(page, "miss");
  await page.keyboard.press("b");
  expect((await read(page)).verdict).toEqual(prior.verdict);
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "start",
  );
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
  await page.click("#lever");
  const frame = page.locator(".frame");
  await expect(frame).toHaveAttribute("data-reveal", "align");
  await expect(page.locator("#reels .reel").first()).toHaveCSS(
    "background-image",
    /linear-gradient\(rgb\(12, 23, 50\)/,
  );
  await expect(page.locator(".light-guide")).toHaveAttribute(
    "data-tone",
    "cyan",
  );
  expect(await centers(page)).toEqual(prior.centers.map(String));
  await expect(page.locator(".stops button:disabled")).toHaveCount(3);
  await expect(page.locator(".spinning")).toHaveCount(0);
  await expect(page.locator("#queued")).toBeEmpty();
  await page.keyboard.press("1");
  await page.locator(".reel").last().click();
  await expectFlowerTravel(page);
  await page.clock.fastForward(flowerLanding - 1);
  await expect(frame).toHaveAttribute("data-reveal", "align");
  await expect(page.locator(".hit-lit")).toHaveCount(0);
  await page.clock.fastForward(1);
  await expect(frame).toHaveAttribute("data-reveal", "session");
  await expect(frame).toHaveClass(/flash/);
  await expect(frame).toHaveAttribute("data-glow", "cyan");
  await expect(page.locator(".light-guide")).toBeVisible();
  await expect(page.locator("main")).not.toHaveClass(/rainbow/);
  expect(await centers(page)).toEqual(["7", "7", "7"]);
  await expect(page.locator(".cell.hit-lit")).toHaveCount(3);
  await page.screenshot({ path: info.outputPath("session-reveal.png") });
  const spin = await read(page);
  expect(spin).toMatchObject({
    games: 1,
    coins: prior.coins - 3,
    totalIn: prior.totalIn + 3,
    verdict: null,
    spin: { stopped: [], forced: true, verdict: prior.verdict },
  });
  await page.clock.fastForward(plateEnd - flowerLanding);
  await expect(page.locator(".light-guide")).toHaveCount(0);
  await expect(frame).toHaveClass(/flash/);
  await page.clock.fastForward(flowerLanding + lightSpan - plateEnd - 1);
  await expect(frame).toHaveAttribute("data-reveal", "session");
  await page.clock.fastForward(1);
  await expect(frame).toHaveAttribute("data-reveal", "release");
  await expect(page.locator(".spinning")).toHaveCount(0);
  await page.clock.fastForward(releaseSpan);
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
  const strips = page.locator(".spinning .strip");
  expect(
    await strips.evaluateAll((els) =>
      els.map((el) => getComputedStyle(el).animationDuration),
    ),
  ).toEqual(["0.75s", "0.75s", "0.75s"]);
  expect(await read(page)).toEqual(spin);
  for (const key of "123") await page.keyboard.press(key);
  await page.keyboard.press("b");
  await page.keyboard.press("Space");
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
});

for (const flag of ["judge"]) {
  test(
    flag +
      "も逆回転で中段にセッション柄が揃うのは1回。虹と導光板の後、本回転中に成功絵を表示",
    async ({ page }) => {
      const prior = await prepare(page, flag);
      expect(prior.verdict).toMatchObject({ won: true, kind: flag });
      await page.keyboard.press("Space");
      await expect(page.locator(".frame[data-jackpot]")).toHaveAttribute(
        "data-reveal",
        "align",
      );
      const guide = page.locator(".light-guide");
      await expect(guide).toHaveAttribute("data-tone", "rainbow");
      await expectFlowerTravel(page, true);
      await page.clock.fastForward(bonusLanding - 1);
      await expect(guide).toBeVisible();
      await expect(page.locator(".frame[data-jackpot]")).toHaveAttribute(
        "data-reveal",
        "align",
      );
      await expect(page.locator(".hit-lit")).toHaveCount(0);
      await page.clock.fastForward(1);
      const frame = page.locator(".frame.flash");
      await expect(frame).toHaveAttribute("data-reveal", "session");
      await expect(frame).toHaveAttribute("data-glow", "rainbow");
      await expect(page.locator(".light-guide")).toBeVisible();
      expect(await centers(page)).toEqual(["7", "7", "7"]);
      await expect(page.locator("#awardArt")).toBeHidden();
      await page.clock.fastForward(plateEnd - bonusLanding);
      await expect(page.locator(".light-guide")).toHaveCount(0);
      await page.clock.fastForward(bonusLanding + lightSpan - plateEnd - 1);
      await expect(frame).toHaveAttribute("data-reveal", "session");
      await page.clock.fastForward(1);
      await expect(page.locator(".frame")).toHaveAttribute(
        "data-reveal",
        "release",
      );
      await expect(page.locator(".spinning")).toHaveCount(0);
      await page.clock.fastForward(releaseSpan);
      await expect(page.locator(".spinning")).toHaveCount(3);
      await expect(page.locator("#awardArt")).toHaveAttribute(
        "data-kind",
        flag,
      );
      // The kind of seven is decided later by LIVE JUDGE.
      await expect(page.locator('#awardArt img[src*="7-"]')).toHaveCount(0);
      await expect(
        page.locator(".frame[data-reveal],.frame[data-jackpot],.light-guide"),
      ).toHaveCount(0);
      expect(await read(page)).toMatchObject({
        hits: 1,
        games: 1,
        coins: prior.coins - 3,
        totalIn: prior.totalIn + 3,
        verdict: null,
        spin: { stopped: [], verdict: prior.verdict },
      });
      await page.keyboard.press("2");
      await expect(page.locator(".spinning")).toHaveCount(2);
      await page.clock.fastForward(125);
      const card = page.locator("#awardArt[data-confirmed]");
      await expect(card).toBeVisible();
      await page.keyboard.press("3");
      await expect(card).toBeVisible();
      await page.keyboard.press("1");
      await expect(card).toBeVisible();
      expect((await read(page)).bonusNotice).toEqual(prior.verdict);
      await page.reload();
      await expect(card).toBeVisible();
      await expect(
        page.locator(".light-guide,.frame[data-reveal]"),
      ).toHaveCount(0);
      await page.click("#lowerPanel");
      await expect(card).toBeHidden();
      await expect(page.locator("#judgeView")).toBeVisible();
      await expect(page.locator(".spinning")).toHaveCount(0);
      expect((await read(page)).bonusNotice).toBeNull();
    },
  );
}
test("予告中のメニューは無効。終了後の開閉や再読込でも予告とBETを繰り返さない", async ({
  page,
}) => {
  await prepare(page, "at");
  await page.click("#lowerPanel");
  await expect(page.locator(".frame")).toHaveAttribute("data-reveal", "align");
  const spin = await read(page);
  await expect(page.locator("#menu")).toBeDisabled();
  await finishReveal(page, "paused");
  await expect(page.locator(".spinning")).toHaveCount(3);
  await page.click("#menu");
  await page.click("#ok");
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
  expect(await read(page)).toEqual(spin);
  await page.reload();
  await expect(page.locator(".spinning")).toHaveCount(3);
  expect(await read(page)).toEqual(spin);
});
test("ボーナス確定の逆回転後も共通ベルの全停止が4コマ以内になる", async ({
  page,
}) => {
  await prepare(page, "judge");
  await forceNext(page, "common");
  await page.keyboard.press("Space");
  await finishReveal(page, "paused");
  const from = (await read(page)).positions;
  expect(from).toEqual([7, 2, 7]);
  for (const i of [0, 1, 2]) {
    await stopReelAt(page, i, period * (i + 1));
    expect(wrap(from[i] - (await read(page)).positions[i])).toBeLessThanOrEqual(
      4,
    );
  }
  expect(await read(page)).toMatchObject({
    lastRole: "bell",
    common: true,
    pay: 15,
  });
});
test("予告中の再読込は入賞済みの進捗を保つ。次の1Gの予約は復帰後に有効", async ({
  page,
}) => {
  await prepare(page, "cz");
  await page.click("#lowerPanel");
  await page.clock.fastForward(flowerLanding);
  await expect(page.locator(".frame.flash")).toBeVisible();
  const spin = await read(page);
  await page.reload();
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator(".frame[data-reveal],.light-guide")).toHaveCount(0);
  expect(await read(page)).toEqual(spin);
  await forceNext(page, "common");
  await page.reload();
  await expect(page.locator("#queued")).toContainText("共通ベル");
  expect(await read(page)).toEqual(spin);
  for (const key of "123") await page.keyboard.press(key);
  await page.click("#lowerPanel");
  expect((await read(page)).spin).toMatchObject({ role: "bell", common: true });
  await expect(page.locator("#queued")).toBeEmpty();
});
async function exposedLeft(page: Page) {
  const cells = page.locator("#reels .reel").first().locator(".cell");
  await expect(page.locator("#reels .shutter")).toHaveCount(0);
  await expect(cells.nth(1)).toHaveAttribute("data-symbol", "2");
  const lower = cells.nth(2);
  await expect(lower).toHaveAttribute("data-symbol", "4");
  await expect(lower).not.toHaveAttribute("aria-hidden", "true");
  const melon = lower.getByRole("img", { name: "スイカ" });
  await expect(melon).toBeVisible();
  await expect(melon).toBeInViewport({ ratio: 0.8 });
  await expect(melon).toHaveCSS("opacity", "1");
  await expect(melon).toHaveAttribute("src", /[/]watermelon[.]/);
  await expect
    .poll(() =>
      melon.evaluate(
        (node) => node instanceof HTMLImageElement && node.naturalWidth > 0,
      ),
    )
    .toBe(true);
  await expect(lower).not.toHaveClass(/hit-lit/);
  await expect(lower).not.toHaveCSS("animation-name", /paylinePulse/);
}

async function middleCherryResult(page: Page) {
  await exposedLeft(page);
  // Read all nine cells in row order, excluding each strip's buffer row.
  // The diagonal BAR line is visible, but only the middle cherry is lit.
  const board = await page
    .locator("#reels .reel .strip")
    .evaluateAll((strips) => {
      const cells = [0, 1, 2].flatMap((row) =>
        strips.map((strip) => strip.children[row]),
      );
      const symbol = (cell: Element) => cell.getAttribute("data-symbol");
      return {
        grid: cells.map(symbol).join(""),
        lights: cells
          .map((cell) => (cell.matches(".hit-lit") ? symbol(cell) : "-"))
          .join(""),
      };
    });
  expect(board).toEqual({ grid: "596251415", lights: "---2-----" });
  await expect(page.locator("#reels .hit-lit")).toHaveCount(1);
  await expect(page.locator('#reels [data-payline="melon"]')).toHaveCount(0);
  await expect(page.locator("#pay")).toHaveText("15");
  await expect(page.locator("#coins")).toHaveText("512");
  expect(await read(page)).toMatchObject({
    spin: null,
    lastRole: "middleCherry",
    positions: [17, 12, 0],
    centers: [2, 5, 1],
    pay: 15,
    coins: 512,
    totalIn: 3,
    totalOut: 15,
  });
}

test("中段チェリーの第1停止から左下スイカを表示。15枚の入賞と前兆は再読込でも維持", async ({
  page,
}, info) => {
  await page.addInitScript(() => {
    Math.random = () => 0.8;
  });
  await page.goto("/");
  await page.click("#menu");
  await page.click("#ok");
  await forceNext(page, "middleCherry");
  await page.click("#lowerPanel");
  await aimReel(page, 0);
  await exposedLeft(page);
  await expect(page.locator("#reels .hit-lit, [data-flashing]")).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".spinning")).toHaveCount(2);
  await exposedLeft(page);
  await aimReel(page, 1);
  await expect(page.locator("#reels .hit-lit, [data-flashing]")).toHaveCount(0);
  await aimReel(page, 2);
  await expect(page.locator("#at")).toHaveText("0");
  await middleCherryResult(page);
  const settled = await read(page);
  expect(settled).toMatchObject({
    games: 1,
    mode: "normal",
    at: 0,
    pledge: { left: 3, award: "judge" },
    verdict: null,
  });
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
  await expect(page.locator(".lcd")).not.toContainText(/チェリー|セッション目/);
  await page.screenshot({
    path: "test-results/" + info.project.name + "/jackpot-cherry.png",
  });
  await page.reload();
  await middleCherryResult(page);
  await expect(page.locator("[data-flashing] .hit-lit")).toHaveCount(0);
  expect(await read(page)).toEqual(settled);
});

test("ST中段チェリーを途中復元して1灯。金V・1000pt・上位権利とダブル以上を保つ", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await addSaveInitScript(
    page,
    (state) => {
      Math.random = () => 0.00001;
      if (!localStorage.getItem("melslot.v3"))
        window.testSave.setItem(
          "melslot.v3",
          JSON.stringify({ s: state, levels: {}, sound: false }),
        );
    },
    { ...initial(), mode: "rush", phase: "st", games: 80, at: 1, left: 4 },
  );
  await page.goto("/");
  await page.click("#lowerPanel");
  await expect(page.locator(".spinning")).toHaveCount(3);
  await aimReel(page, 0);
  await aimReel(page, 2);
  expect((await read(page)).spin).toMatchObject({
    role: "middleCherry",
    forced: false,
    stopped: [0, 2],
  });
  await page.reload();
  await expect(page.locator(".spinning")).toHaveCount(1);
  await exposedLeft(page);
  await expect(page.locator("#reels .hit-lit, [data-flashing]")).toHaveCount(0);
  await aimReel(page, 1);
  await middleCherryResult(page);
  await expect(
    page
      .locator("#stStory[data-step=v] .st-v")
      .getByRole("img", { name: "V", exact: true }),
  ).toBeVisible();
  expect(await read(page)).toMatchObject({
    games: 81,
    points: 1000,
    upperTicket: true,
    hold: {
      guaranteed: true,
      middle: true,
      right: { floor: "double", middle: true },
    },
  });
});

test("中段チェリーの右BARを取りこぼしても左チェリーだけ点灯して15枚", async ({
  page,
}) => {
  await page.goto("/");
  await forceNext(page, "middleCherry");
  await page.click("#lowerPanel");
  await aimReel(page, 0);
  await aimReel(page, 1);
  const from = (await read(page)).positions[2];
  await page.reload();
  await stopReelAt(page, 2, (wrap(from - 5) * period) / stopCount);
  const result = await read(page);
  expect(result).toMatchObject({ pay: 15, lastRole: "middleCherry" });
  expect(result.positions[2]).not.toBe(0);
  await expect(page.locator(".hit-lit")).toHaveCount(1);
  await expect(page.locator(".hit-lit")).toHaveAttribute("data-symbol", "2");
});
