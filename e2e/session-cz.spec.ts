import type { Page } from "@playwright/test";
import type { GameState } from "../src/engine/types.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import { parts } from "../src/zone-score.ts";
import { enterBonus } from "./bonus-entry.ts";
import {
  createSave,
  test,
  expect,
  fixQuestionRoll,
  pullLever,
} from "./fixtures.ts";
import { forceDetails, forceNext } from "./debug.ts";
import { finishReveal } from "./award-controls.ts";
import { listenForBuffers, screenPrint } from "./screen-print.ts";
import { observeTakes, readyTakes } from "./takes.ts";

const guide = ".lcd > .light-guide";
function read(page: Page): Promise<GameState> {
  return page.evaluate(() => JSON.parse(localStorage.getItem("melslot.v2")!).s);
}
// The symbols in the given row of each reel, from the top (0) to the bottom.
// After the lever freeze the old centre sits at the bottom of the outer
// reels and at the top of the middle one.
async function moved(page: Page) {
  const [top, bottom] = await Promise.all([row(page, 0), row(page, 2)]);
  return [bottom[0], top[1], bottom[2]];
}
function row(page: Page, at: number) {
  return page
    .locator(".reel .strip")
    .evaluateAll(
      (strips, n) =>
        strips.map((strip) => strip.children[n].getAttribute("data-symbol")),
      at,
    );
}
async function press(page: Page, keys = "123") {
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
  for (const key of keys) await page.keyboard.press(key);
}
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0.99;
  });
  await page.goto("/");
});

for (const [kind, game, final] of [
  ["cz", "5", false],
  ["cz", "8", true],
  ["high", "8", true],
  ["extra", "10", true],
] as const) {
  test(`${kind}の${game}Gの外れで集中線の拡大を滑らかに戻す`, async ({
    page,
  }) => {
    const now = Date.now();
    await page.clock.install({ time: now });
    await page.clock.pauseAt(now + 60000);
    await page.reload();
    await forceDetails(page, kind, {
      result: "miss",
      game,
      role: "bell",
      freeze: "red",
    });
    await pullLever(page);
    await press(page);
    const question = page.locator("#suspense");
    const backdrop = page.locator("#backdrop");
    await expect(question).toBeVisible();
    await expect(backdrop).toHaveCSS("scale", "1.08");
    await page.addStyleTag({
      content: "#failure::after { animation-play-state: paused !important }",
    });
    if (!final) {
      await backdrop.evaluate((el) => {
        el.addEventListener(
          "transitionrun",
          () => {
            for (const animation of el.getAnimations()) {
              if (
                "transitionProperty" in animation &&
                animation.transitionProperty === "scale"
              )
                animation.pause();
            }
          },
          { once: true },
        );
      });
    }
    await pullLever(page);
    await expect(page.locator('.frame[data-reveal="freeze"]')).toBeVisible();
    await expect(backdrop).toHaveCSS("scale", "1.08");
    await expect(page.locator(".focus-lines")).toBeVisible();
    const pose = await backdrop.evaluate((el) => {
      const { a, d, e, f } = new DOMMatrix(getComputedStyle(el).transform);
      return [a, d, e, f];
    });
    await page.clock.runFor(2700);
    await expect(question).toBeHidden();
    await expect(page.locator(".focus-lines")).toBeHidden();
    const failure = page.locator("#failure");
    await expect(failure).toHaveCount(final ? 1 : 0);
    const samples = await (final ? failure : backdrop).evaluate(
      (el, result) => {
        const view = () => getComputedStyle(el, result ? "::after" : null);
        const motion = el
          .getAnimations({ subtree: result })
          .find((a) =>
            result
              ? "animationName" in a && a.animationName === "pull-back"
              : "transitionProperty" in a && a.transitionProperty === "scale",
          )!;
        const duration = motion.effect!.getTiming().duration;
        motion.pause();
        const frames = [0, 100, 200].map((ms) => {
          motion.currentTime = ms;
          const { scale, transform } = view();
          const { a, d, e, f } = new DOMMatrix(
            transform === "none" ? undefined : transform,
          );
          return {
            scale: scale === "none" ? 1 : Number(scale),
            pose: [a, d, e, f],
          };
        });
        return { duration, frames };
      },
      final,
    );
    expect(samples.duration).toBe(200);
    const [first, mid, last] = samples.frames;
    expect(first.scale).toBe(1.08);
    expect(mid.scale).toBeLessThan(first.scale);
    expect(mid.scale).toBeGreaterThan(1);
    expect(last.scale).toBe(1);
    if (final) {
      // Browsers can settle the camera pause on the next composited frame.
      for (const [i, value] of first.pose.entries()) {
        expect(value).toBeCloseTo(pose[i], 1);
      }
      expect(last.pose).toEqual([1, 1, 0, 0]);
      await page.reload();
      await expect(failure).toHaveAttribute("data-restored", "");
      await expect(failure).not.toHaveAttribute("data-question-crop");
    }
  });
}

for (const [kind, color] of [
  ["cz", "blue"],
  ["high", "green"],
]) {
  test(
    kind +
      "は小役で決めた" +
      color +
      "の光が次のレバーで上下から差し込み、外れなら通常回転に戻る",
    async ({ page }) => {
      await forceDetails(page, kind, {
        result: "miss",
        game: "5",
        role: "bell",
        freeze: color,
      });
      await page.click("#lowerPanel");
      // The lever that drew the bell shows nothing. Its freeze waits.
      await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
      await press(page);
      expect(await read(page)).toMatchObject({ mode: "cz", czFreeze: color });
      // The menu and a reload keep the freeze for the next lever.
      await page.click("#menu");
      await page.click("#ok");
      await page.reload();
      const frame = page.locator(".frame");
      const now = Date.now();
      await page.clock.install({ time: now });
      await page.clock.pauseAt(now + 60000);
      await page.reload();
      const centre = await row(page, 1);
      await page.click("#lowerPanel");
      await expect(frame).toHaveAttribute("data-reveal", "freeze");
      await expect(frame).toHaveAttribute("data-glow", color);
      await expect(frame).toHaveClass(/flash/);
      // The glass stays dark until a win.
      await expect(page.locator(guide)).toHaveCount(0);
      await expect(page.locator("#reels")).toHaveAttribute("aria-busy", "true");
      // The reels move one cell and hold with their symbols fully lit.
      await expect(page.locator(".spinning")).toHaveCount(0);
      const wheels = page.locator("#reels");
      await expect(wheels).toHaveCSS("background-image", /linear-gradient/);
      const reels = wheels.locator(".reel");
      await expect(reels).toHaveCount(3);
      const freezeLight = await reels
        .first()
        .evaluate((el) => getComputedStyle(el, "::before").backgroundImage);
      expect(freezeLight).toContain("linear-gradient");
      const sideLamps = page.locator(".cabinet-glass > i");
      expect(
        await sideLamps.evaluateAll((lamps) =>
          lamps.map((lamp) => getComputedStyle(lamp).backgroundImage),
        ),
      ).toEqual(Array(2).fill(expect.stringContaining(freezeLight)));
      expect(
        await reels.evaluateAll((elements) =>
          elements.flatMap((reel) =>
            ["::before", "::after"].map((part) => {
              const style = getComputedStyle(reel, part);
              return [
                style.backgroundImage,
                style.maskImage.includes("radial-gradient"),
                style.mixBlendMode,
                style.animationName,
                style.animationDuration,
                style.animationIterationCount,
              ];
            }),
          ),
        ),
      ).toEqual(
        Array(6).fill([
          freezeLight,
          true,
          "screen",
          "freezeBlink",
          "0.2s",
          "infinite",
        ]),
      );
      expect(await read(page)).toMatchObject({
        czFreeze: "",
        spin: { freeze: color, stopped: [] },
      });
      // Stops are ignored while the reels are locked.
      await page.keyboard.press("1");
      expect((await read(page)).spin?.stopped).toEqual([]);
      await page.clock.runFor(200);
      expect(await moved(page)).toEqual(centre);
      const prints = wheels.locator(".cell:nth-child(-n+3)");
      await expect(prints).toHaveCount(9);
      expect(
        await prints.evaluateAll((nodes) =>
          nodes.map((node) => [
            getComputedStyle(node).filter,
            node.getAnimations().length,
          ]),
        ),
      ).toEqual(Array(9).fill(["none", 0]));
      // They wait 2.5 s in the freeze color.
      await page.clock.runFor(2499);
      await expect(frame).toHaveAttribute("data-reveal", "freeze");
      expect(await moved(page)).toEqual(centre);
      const frozen = await row(page, 1);
      await expect(page.locator(guide)).toHaveCount(0);
      await page.clock.runFor(1);
      await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
      await expect(page.locator(guide)).toHaveCount(0);
      await expect(page.locator(".spinning")).toHaveCount(3);
      expect(await row(page, 1)).toEqual(frozen);
      await expect(wheels.locator(".cell").first()).toHaveCSS("filter", "none");
      expect(
        await reels.evaluateAll((elements) =>
          elements.flatMap((reel) =>
            ["::before", "::after"].map(
              (part) => getComputedStyle(reel, part).animationName,
            ),
          ),
        ),
      ).toEqual(Array(6).fill("none"));
      expect(
        await sideLamps.evaluateAll((lamps) =>
          lamps.map((lamp) => getComputedStyle(lamp).backgroundImage),
        ),
      ).toEqual(Array(2).fill(expect.not.stringContaining(freezeLight)));
      expect(
        await page
          .locator(".reel .strip")
          .evaluateAll((strips) =>
            strips.map((strip) => getComputedStyle(strip).animationDirection),
          ),
      ).toEqual(["normal", "normal", "normal"]);
      await expect(page.locator("#suspense")).toBeHidden();
      await press(page);
      expect(await read(page)).toMatchObject({ mode: "cz", czFreeze: "" });
    },
  );
}

for (const [kind, game, line] of [
  ["cz", "3", "音は重なるか…!?"],
  ["extra", "3", "響き合うか…!?"],
  ["cz", "8", "音は重なるか…!?"],
  ["extra", "10", "響き合うか…!?"],
]) {
  test(
    kind +
      "の" +
      game +
      "Gの当たりと外れは白字幕なら第3停止まで画面も音も同じ。レバーでは同じ色でフリーズ",
    async ({ page }, info) => {
      await page.addInitScript(listenForBuffers);
      await observeTakes(page);
      await fixQuestionRoll(page, 0.98);
      const now = Date.now();
      await page.clock.install({ time: now });
      await page.clock.pauseAt(now + 60000);
      await page.reload();
      const frame = page.locator(".frame");
      const prints: Awaited<ReturnType<typeof screenPrint>>[] = [];
      const loops = () =>
        page.evaluate(() =>
          window.heard.filter((cue) => cue.endsWith(" loop")),
        );
      const { beats, bpm } = kind === "extra" ? parts.festival : parts.session;
      const loop = Math.round((beats * 60000) / bpm) + " loop";
      for (const result of ["miss", "now"]) {
        await createSave(page);
        await page.reload();
        await readyTakes(page);
        await page.addStyleTag({
          content:
            ".strip[data-flashing] .cell { animation-play-state: paused !important }",
        });
        await forceDetails(page, kind, {
          result,
          game,
          role: "bell",
          freeze: "red",
        });
        await page.click("#lowerPanel");
        // Finish decoding the session track before recording the stop sounds.
        await expect.poll(loops).toEqual([loop]);
        await press(page);
        await expect(page.locator("#suspense")).toHaveText(line);
        await expect(page.locator("#backdrop")).toHaveCSS("scale", "1.08");
        await expect(page.locator("#backdrop")).toHaveCSS(
          "animation-play-state",
          "paused",
        );
        // CSS animation time is independent of the paused JS clock.
        await expect(page.locator("#lever")).not.toHaveClass(/\bstrike\b/);
        await expect(page.locator(".stops .stop-hit")).toHaveCount(0);
        await expect(
          page.locator('[data-flashing][data-payline="bell"] .hit-lit'),
        ).toHaveCount(3);
        // Landing strips temporarily include the extra symbols traversed by
        // the brake. Compare only after all three landing motions settle.
        await expect(page.locator(".reel .strip > .cell")).toHaveCount(12);
        prints.push(await screenPrint(page));
        await pullLever(page);
        await expect(frame).toHaveAttribute("data-reveal", "freeze");
        await expect(frame).toHaveAttribute("data-glow", "red");
        await expect(page.locator(guide)).toHaveCount(0);
        await page.clock.runFor(2699);
        await expect(frame).toHaveAttribute("data-reveal", "freeze");
        await expect(frame).toHaveAttribute("data-glow", "red");
        await page.clock.runFor(12000);
        await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
        await expect(page.locator(".spinning")).toHaveCount(3);
        // After the freeze the air shows the result: a middle miss cools down
        // and a finished session leaves.
        const middleMiss = result === "miss" && game === "3";
        const air = page.locator(".session-air");
        if (middleMiss) await expect(air).not.toHaveAttribute("data-finale");
        else await expect(air).toHaveCount(0);
        await press(page);
        await page.evaluate(() => localStorage.clear());
        await page.reload();
      }
      const [miss, won] = prints;
      expect(won.seen).toEqual(miss.seen);
      // WebKit and Firefox may decode the stop sample after the print.
      if (info.project.name === "chrome") expect(won.heard).toEqual(miss.heard);
    },
  );
}

test("和楽器も小役で決めたフリーズを次のレバーで再生し、問いかけは響き合うか", async ({
  page,
}) => {
  await forceDetails(page, "extra", {
    result: "miss",
    game: "5",
    role: "bell",
    freeze: "green",
  });
  await page.click("#lowerPanel");
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
  await press(page);
  await expect(page.locator("#suspense")).toHaveText("響き合うか…!?");
  expect(await read(page)).toMatchObject({ mode: "extra", czFreeze: "green" });
  await page.reload();
  await expect(page.locator("#suspense")).toHaveText("響き合うか…!?");
  await page.click("#lowerPanel");
  const frame = page.locator(".frame");
  await expect(frame).toHaveAttribute("data-reveal", "freeze");
  await expect(frame).toHaveAttribute("data-glow", "green");
  await expect(page.locator(guide)).toHaveCount(0);
  await expect(page.locator("#suspense")).toBeHidden();
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0, {
    timeout: 9000,
  });
  await expect(page.locator(guide)).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await press(page);
  expect(await read(page)).toMatchObject({ mode: "extra", left: 4 });
});

for (const [kind, game] of [
  ["cz", "1"],
  ["high", "4"],
  ["cz", "8"],
]) {
  test(
    kind +
      "の" +
      game +
      "Gの第3停止で当落を伏せ、次のレバーでプロローグBONUS。追加のCZ消化なし",
    async ({ page }) => {
      await forceDetails(page, kind, {
        result: "now",
        game,
        freeze: "red",
      });
      await page.click("#lowerPanel");
      await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
      await press(page, "21");
      await expect(page.locator(guide)).toHaveCount(0);
      expect(await read(page)).toMatchObject({
        mode: "cz",
        games: 0,
        at: 0,
        left: 9 - Number(game),
        spin: { stopped: [1, 0] },
      });
      await page.reload();
      await press(page, "3");
      const question = page.locator("#suspense");
      await expect(question).toHaveText("音は重なるか…!?");
      await expect(page.locator(guide)).toHaveCount(0);
      await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
      await expect(page.locator(".lcd > video")).toBeHidden();
      await expect(page.locator("#at")).toHaveText("0");
      await expect(page.locator("#phrase")).toHaveCount(0);
      const prior = await read(page);
      expect(prior).toMatchObject({
        mode: "bonus",
        bonusType: "opening",
        left: 100,
        games: 1,
        at: 1,
        lastClip: "live",
        verdict: { won: true, kind: "opening", clip: "live" },
        spin: null,
        totalIn: 3,
      });
      const now = Date.now();
      await page.clock.install({ time: now });
      await page.clock.pauseAt(now + 60000);
      await page.reload();
      await expect(page.locator(guide)).toHaveCount(0);
      await expect(question).toBeVisible();
      await expect(page.locator("#stage")).toHaveText(
        kind === "high" ? "超セッション" : "セッション",
      );
      await forceNext(page, "bell");
      const centre = await row(page, 1);
      await page.click("#lowerPanel");
      await expect(page.locator("#reels")).toHaveAttribute("aria-busy", "true");
      await expect(question).toBeHidden();
      await expect(page.locator(".frame")).toHaveAttribute("data-glow", "red");
      await expect(page.locator(guide)).toHaveCount(0);
      await expect(page.locator(".frame[data-jackpot]")).toHaveCount(0);
      await expect(page.locator("#awardArt")).toBeHidden();
      // The colored one-cell hold turns back into the line with the rainbow
      // glass after 2.5 s.
      await page.clock.runFor(200);
      expect(await moved(page)).toEqual(centre);
      await expect(page.locator(guide)).toHaveCount(0);
      await page.clock.runFor(2500);
      const frame = page.locator(".frame");
      await expect(frame).toHaveAttribute("data-reveal", "align");
      await expect(page.locator(guide)).toHaveAttribute("data-tone", "rainbow");
      // The bonus reverse spin is longer than the session one.
      for (let step = 0; step < 12; step++) {
        if ((await frame.getAttribute("data-reveal")) === "session") break;
        await page.clock.runFor(250);
      }
      await expect(frame).toHaveAttribute("data-reveal", "session");
      await expect(page.locator(".hit-lit")).toHaveCount(3);
      await finishReveal(page, "paused");
      await expect(question).toBeHidden();
      await expect(page.locator("#awardArt")).toHaveText(/プロローグBONUS/);
      await expect(page.locator("#stage")).toHaveText("プロローグBONUS");
      await expect(page.locator("#count")).toHaveText("LAST 100");
      await expect(page.locator("#at")).toHaveText("1");
      await press(page);
      await expect(page.locator(guide)).toHaveCount(0);
      expect(await read(page)).toMatchObject({
        mode: "bonus",
        bonusType: "opening",
        at: 1,
        games: 2,
        totalIn: 6,
        left: 85,
        spin: null,
        verdict: null,
      });
    },
  );
}

test("上位CZの和楽器合奏。途中当選も最終G復活も、次のレバーのフリーズから上位ATへ直行", async ({
  page,
}) => {
  const now = Date.now();
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60_000);
  await page.reload();

  const movie = page.locator(".lcd > video");
  const question = page.locator("#suspense");
  const award = page.locator('#awardArt[data-kind="upper"]');
  for (const result of ["now", "revive"]) {
    await forceDetails(
      page,
      "extra",
      result === "now"
        ? { result, game: "4", role: "replay", freeze: "red" }
        : { result },
    );
    await page.click("#lowerPanel");
    await press(page, "31");
    const prior = await read(page);
    expect(prior.mode).toBe("extra");
    expect(prior.left).toBe(result === "now" ? 7 : 1);
    await press(page, "2");
    await expect(question).toHaveText("響き合うか…!?");
    await expect(page.locator(guide)).toHaveCount(0);
    await expect(movie).toBeHidden();
    await expect(award).toBeHidden();
    expect(await read(page)).toMatchObject({
      games: prior.games + 1,
      mode: "rush",
      phase: "main",
      upper: true,
      left: 50,
      lastClip: "live",
      czFreeze: result === "now" ? "red" : "rainbow",
      verdict: { won: true, kind: "upper", clip: "live" },
    });
    if (result === "revive") expect((await read(page)).message).toMatch(/復活/);
    await page.reload();
    await expect(question).toBeVisible();
    await forceNext(page, "miss");
    await page.click("#lowerPanel");
    // The freeze reveals the win before the upper live opens.
    const frame = page.locator(".frame");
    await expect(frame).toHaveAttribute("data-reveal", "freeze");
    await expect(frame).toHaveAttribute(
      "data-glow",
      result === "now" ? "red" : "rainbow",
    );
    await expect(question).toBeHidden();
    await expect(award).toBeHidden();
    await finishReveal(page, "paused");
    await expect(award.locator("b")).toHaveText("成功！");
    await expect(movie).toBeHidden();
    await expect(page.locator(guide)).toHaveCount(0);
    await expect(page.locator(".spinning")).toHaveCount(3);
    await press(page);
    await expect(award).toBeVisible();
    expect(await read(page)).toMatchObject({
      resultNotice: { won: true, kind: "upper", clip: "live" },
      games: prior.games + 2,
      upper: true,
      left: 50,
      verdict: null,
    });
  }
});

test("BONUSの期待演出からレバーでセッション柄を揃える", async ({ page }) => {
  await forceNext(page, "judge");
  await page.click("#lowerPanel");
  await press(page);
  await expect(page.locator("#suspense")).toHaveText("つながるか…!?");
  await expect(page.locator(guide)).toHaveCount(0);
  await page.click("#lowerPanel");
  await expect(page.locator(guide + " .guide-burst")).toHaveCount(1);
  await expect(page.locator(guide)).toHaveCount(0);
  await expect(page.locator("#awardArt")).toContainText("ボーナス確定");
  await press(page);
  // Continue from a paying red single, after LIVE JUDGE has decided it.
  const bonus = enterBonus(initial(), "bonus");
  expect(start(bonus, "common", () => 0.99)).toBe(true);
  for (const i of [0, 1, 2]) expect(stop(bonus, i)).toBe(true);
  await page.evaluate((state) => {
    const saved = JSON.parse(localStorage.getItem("melslot.v2") ?? "{}");
    localStorage.setItem(
      "melslot.v2",
      JSON.stringify({ levels: {}, sound: false, ...saved, s: state }),
    );
  }, bonus);
  await page.reload();

  for (const reduced of [false, true]) {
    await forceDetails(page, "cz", { result: "now", game: "2" });
    await page.click("#lowerPanel");
    await press(page);
    // Forcing a new contest interrupts the current bonus. Only its
    // payout result may appear before the next accepted lever.
    const result = page.locator("#bonusResult");
    await page.keyboard.press("b");
    await expect(result).toBeVisible();
    await expect(result).toHaveAttribute(
      "data-kind",
      reduced ? "opening" : "bonus",
    );
    await expect(result).toHaveText(/^\s*TOTAL[0-9,]+枚$/);
    await expect(page.locator("#suspense")).toBeHidden();
    await expect(page.locator("#awardArt")).toBeHidden();
    await page.click("#lowerPanel");
    await finishReveal(page);
    await expect(result).toBeHidden();
    await expect(page.locator("#awardArt")).toContainText("プロローグBONUS");
    await expect(page.locator(".spinning")).toHaveCount(3);
    await press(page);
  }
});
