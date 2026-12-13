import { finishReveal } from "./award-controls.ts";
import type { Page } from "@playwright/test";
import type { GameState } from "../src/engine/types.ts";
import { forceNext } from "./debug.ts";
import { test, expect } from "./fixtures.ts";

test("小役専用の発光・狙え表示はなく、全役で通常速度を保つ", async ({
  page,
}, info) => {
  await page.addInitScript(() => {
    Math.random = () => 0.95;
  });
  await page.goto("/");

  await page.click("#menu");
  await page.selectOption("#moviesMode", "off");
  await page.click("#ok");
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
  if (manualBet) {
    await page.click("#menu");
    await page.check("#manualBet");
    await page.selectOption("#moviesMode", "major");
    await page.click("#ok");
  }
  await forceNext(page, flag);
  if (manualBet) await page.click("#lowerPanel");
  await page.click("#lowerPanel");
  for (const key of "321") await page.keyboard.press(key);
  await expect(
    page.locator(".frame[data-reveal], .reel .land, .spinning"),
  ).toHaveCount(0);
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
  return page.evaluate(() => JSON.parse(localStorage.getItem("melslot.v1")!).s);
}
function centers(page: Page) {
  return page
    .locator(".reel .cell:nth-child(2)")
    .evaluateAll((els) => els.map((cell) => cell.getAttribute("data-symbol")));
}

// Session reels rebound briefly. Bonus reels make one extra revolution and
// converge on the downbeat. In both cases the bottom cell covers the viewport.
async function reverseTravel(page: Page, jackpot = false) {
  const travel = await page.locator(".reel .strip").evaluateAll((els) =>
    els.map((strip) => {
      const [motion] = strip.getAnimations();
      const duration = Number(motion.effect!.getTiming().duration);
      motion.pause();
      motion.currentTime = 0;
      const start = strip.getBoundingClientRect();
      let covered = true;
      const cells = [0, 0.25, 0.5, 0.75, 0.96, 1].map((time) => {
        motion.currentTime = duration * time;
        const last = strip.lastElementChild!.getBoundingClientRect();
        const top = strip.getBoundingClientRect().top;
        covered &&= top <= start.top && last.bottom >= start.bottom;
        return ((start.top - top) * 3) / start.height;
      });
      return { cells, covered, duration, length: strip.childElementCount };
    }),
  );
  expect(travel).toHaveLength(3);
  for (const { cells, covered, duration, length } of travel) {
    expect(covered).toBe(true);
    const [start, quarter, middle, late, rebound, end] = cells;
    expect(start).toBe(0);
    expect(quarter).toBeGreaterThan(start);
    expect(middle).toBeGreaterThan(quarter);
    expect(late).toBeGreaterThan(middle);
    expect(end).toBeGreaterThan(late);
    if (jackpot) {
      expect(duration).toBe(2000);
      expect(rebound).toBeGreaterThan(late);
      expect(rebound).toBeLessThan(end);
    } else expect(rebound).toBeGreaterThan(end);
    expect(end).toBeCloseTo(length - 4, 1);
    expect(Math.round(end)).toBeGreaterThanOrEqual(jackpot ? 60 : 40);
    expect(Math.round(end)).toBeLessThan(jackpot ? 80 : 60);
  }
}

test("CZは次のレバーだけで中段に3つの花。MAX BETと途中の停止入力で進まない", async ({
  page,
}, info) => {
  const prior = await prepare(page, "cz", true);
  expect(prior.verdict).toEqual({ won: true, kind: "cz", clip: "session" });
  await page.reload();
  await forceNext(page, "miss");
  await page.click("#lowerPanel");
  expect((await read(page)).verdict).toEqual(prior.verdict);
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "lever",
  );
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
  await page.click("#lever");
  const frame = page.locator(".frame");
  await expect(frame).toHaveAttribute("data-reveal", "align");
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
  const durations = await page
    .locator(".reel .strip")
    .evaluateAll((els) =>
      els.map((el) => el.getAnimations()[0]?.effect?.getTiming().duration),
    );
  expect(durations).toEqual(expect.arrayContaining([820, 910, 1000]));
  await reverseTravel(page);
  await page.clock.fastForward(1000);
  await expect(frame).toHaveAttribute("data-reveal", "session");
  await expect(frame).toHaveClass(/flash/);
  await expect(frame).toHaveAttribute("data-glow", "cyan");
  await expect(page.locator(".light-guide")).toBeVisible();
  await expect(page.locator("main")).not.toHaveClass(/rainbow/);
  expect(await centers(page)).toEqual(["7", "7", "7"]);
  await expect(page.locator(".cell.hit-lit")).toHaveCount(3);
  await page.locator("#reels").evaluate((el) => {
    for (const animation of el.getAnimations({ subtree: true }))
      if (
        animation instanceof CSSAnimation &&
        animation.animationName === "reelBloom"
      )
        animation.finish();
  });
  await page.screenshot({ path: info.outputPath("session-reveal.png") });
  const spin = await read(page);
  expect(spin).toMatchObject({
    games: 1,
    coins: prior.coins - 3,
    totalIn: prior.totalIn + 3,
    verdict: null,
    spin: { stopped: [], forced: true, verdict: prior.verdict },
  });
  await page.clock.fastForward(2000);
  await expect(page.locator(".light-guide")).toHaveCount(0);
  await expect(frame).toHaveClass(/flash/);
  await page.clock.fastForward(499);
  await expect(frame).toHaveAttribute("data-reveal", "session");
  await page.clock.fastForward(1);
  await expect(frame).toHaveAttribute("data-reveal", "release");
  await expect(page.locator(".spinning")).toHaveCount(0);
  await page.clock.fastForward(130);
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
  const strips = page.locator(".spinning .strip");
  expect(
    await strips.evaluateAll((els) =>
      els.map((el) => getComputedStyle(el).animationDuration),
    ),
  ).toEqual(["0.75s", "0.75s", "0.75s"]);
  expect(await read(page)).toEqual(spin);
  for (const key of "123") await page.keyboard.press(key);
  await page.keyboard.press("Space");
  await page.keyboard.press("Space");
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
});

for (const [flag, color] of [
  ["bonus", "red"],
  ["blue", "blue"],
  ["premium", "red"],
]) {
  test(
    flag + "も逆回転は中段の花1回。虹と導光板の後、本回転中に成功絵で7を表示",
    async ({ page }) => {
      const prior = await prepare(page, flag);
      expect(prior.verdict).toMatchObject({ won: true, kind: flag });
      await expect(page.locator("#attack")).toBeHidden();
      await page.keyboard.press("Space");
      await expect(page.locator(".frame[data-jackpot]")).toHaveAttribute(
        "data-reveal",
        "align",
      );
      const guide = page.locator(".light-guide");
      await expect(guide).toHaveAttribute("data-tone", "rainbow");
      await reverseTravel(page, true);
      await page.clock.fastForward(1999);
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
      await page.clock.fastForward(1000);
      await expect(page.locator(".light-guide")).toHaveCount(0);
      await page.clock.fastForward(1499);
      await expect(frame).toHaveAttribute("data-reveal", "session");
      await page.clock.fastForward(1);
      await expect(page.locator(".frame")).toHaveAttribute(
        "data-reveal",
        "release",
      );
      await expect(page.locator(".spinning")).toHaveCount(0);
      await page.clock.fastForward(130);
      await expect(page.locator(".spinning")).toHaveCount(3);
      await expect(page.locator("#awardArt")).toBeVisible();
      await expect(
        page.locator('#awardArt img[src$="7-' + color + '.png"]'),
      ).toHaveCount(1);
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
      await forceNext(page, "miss");
      await page.click("#lowerPanel");
      await expect(card).toBeHidden();
      await expect(page.locator(".spinning")).toHaveCount(3);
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
test("予告中の再読込は入賞済みの進捗を保つ。次の1Gの予約は復帰後に有効", async ({
  page,
}) => {
  await prepare(page, "cz");
  await page.click("#lowerPanel");
  await page.clock.fastForward(1000);
  await expect(page.locator(".frame.flash")).toBeVisible();
  const spin = await read(page);
  await page.reload();
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator(".frame[data-reveal],.light-guide")).toHaveCount(0);
  expect(await read(page)).toEqual(spin);
  await forceNext(page, "common");
  await page.reload();
  await expect(page.locator("#queued")).toContainText("右下がりベル");
  expect(await read(page)).toEqual(spin);
  for (const key of "123") await page.keyboard.press(key);
  await page.click("#lowerPanel");
  expect((await read(page)).spin).toMatchObject({ role: "bell", common: true });
  await expect(page.locator("#queued")).toBeEmpty();
});
test("中段チェリーを強制し左下段のシャッターと当選時の出目を復元", async ({
  page,
}, info) => {
  await page.addInitScript(() => {
    Math.random = () => 0.8;
  });
  await page.goto("/");
  await page.click("#menu");
  await page.selectOption("#moviesMode", "off");
  await page.click("#ok");
  await forceNext(page, "middleCherry");
  await page.click("#lowerPanel");
  await page.keyboard.press("1");
  const left = page.locator("#reels .reel").first();
  await expect(left.locator(".cell").nth(1)).toHaveAttribute(
    "data-symbol",
    "2",
  );
  await expect(left.locator(".cell").nth(2)).toHaveClass(/shutter/);
  await page.reload();
  await expect(left.locator(".shutter")).toBeVisible();
  await page.keyboard.press("2");
  await page.keyboard.press("3");
  await expect(page.locator("#at")).toHaveText("0");
  expect((await read(page)).at).toBe(1);
  await expect(page.locator("#pay")).toHaveText("2");
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
  await expect(page.locator(".lcd")).not.toContainText(/チェリー|セッション目/);
  await expect(left.locator('[data-symbol="4"]')).toHaveCount(0);
  await page.screenshot({
    path: "test-results/" + info.project.name + "/jackpot-cherry.png",
  });
});
