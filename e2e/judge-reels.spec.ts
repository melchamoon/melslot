import { judgeLanding, lightSpan } from "./reveal-times.ts";
import type { Page } from "@playwright/test";
import type { GameState, JudgeKind } from "../src/engine/types.ts";
import { acceptAward } from "./award-controls.ts";
import { forceDetails } from "./debug.ts";
import { checkPass, landingLights } from "./judge-rainbow.ts";
import { test, expect } from "./fixtures.ts";
import { display, samples, visibility } from "./reel-pulse.ts";

function saved(page: Page): Promise<GameState> {
  return page.evaluate(() => JSON.parse(localStorage.getItem("melslot.v2")!).s);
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

// Read the computed effects. A data attribute without an actual animated
// frame or an accidentally persistent rainbow must not pass the test.
function border() {
  const frame = document.querySelector(".frame")!;
  const rim = getComputedStyle(frame);
  const edge = getComputedStyle(frame, "::after");
  const bay = frame.closest(".bay")!;
  const sides = [
    getComputedStyle(bay, "::before"),
    getComputedStyle(bay, "::after"),
  ];
  const lights = [rim, edge, ...sides];
  return {
    flag: frame.hasAttribute("data-blue-run"),
    spectrum: rim.animationName.includes("seven-spectrum"),
    sweep: edge.animationName.includes("seven-sweep"),
    paused: lights.every((s) => s.animationPlayState === "paused"),
    rails: sides.filter((s) => s.animationName.includes("seven-risers")).length,
    times: lights.map((s) => parseFloat(s.animationDuration) * 1000),
    gradient: rim.backgroundImage,
    transparent: edge.pointerEvents === "none",
  };
}

async function expectRun(page: Page, active: boolean) {
  const state = await page.evaluate(border);
  expect(state).toMatchObject({
    flag: active,
    spectrum: active,
    sweep: active,
    rails: active ? 2 : 0,
  });
  if (!active) return;
  expect(state.times).toEqual(Array(4).fill(judgeLanding.blue));
  expect(state.transparent).toBe(true);
  expect(state.gradient).toContain("gradient(");
  const hues = new Set(state.gradient.match(/rgba?\([^)]+\)/g));
  expect(hues.size).toBeGreaterThanOrEqual(6);
  expect(state.paused).toBe(false);
}

function sweepPositions() {
  const frame = document.querySelector(".frame")!;
  const glow = frame
    .getAnimations()
    .find(
      (a) => a instanceof CSSAnimation && a.animationName === "seven-spectrum",
    )!;
  const position = glow.currentTime;
  glow.pause();
  const positions = [0, 1250, 3000].map((t) => {
    glow.currentTime = t;
    return getComputedStyle(frame).backgroundPosition;
  });
  glow.currentTime = position ?? 0;
  glow.play();
  return positions;
}
const dark = { white: false, lamps: 0 };

async function sevenFlash(page: Page, kind: JudgeKind) {
  const { fill, duration, repeats, lit } = await page.evaluate(samples);
  expect(fill).toBe("rgb(255, 255, 255)");
  expect(duration).toBeGreaterThan(0);
  expect(duration).toBeLessThanOrEqual(0.16);
  expect(repeats).toBe("1");
  // Four DOM cells per reel, including the invisible lower safety cell.
  expect(lit.map((c) => c.index)).toEqual(
    kind === "double" ? [0, 2, 5, 8, 10] : [1, 5, 9],
  );
  for (const cell of lit) {
    expect(cell.symbol).toBe(kind === "blue" ? "3" : "0");
    expect(cell.period).toBe(100);
    expect(cell.cycles).toBe(25);
    for (const [
      i,
      { lamp, ink, surface, sources, backdrop },
    ] of cell.levels.entries()) {
      // The centre leads. The outside pair answers half a period later.
      const bright = (cell.index === 5) === (i % 2 === 0);
      expect(ink).toBe(1);
      expect(surface).toBe(1);
      expect(sources).toBe(5);
      expect(lamp[3] / 255).toBeCloseTo(bright ? 1 : 22 / 255, 2);
      expect(backdrop[3]).toBe(255);
      if (bright) {
        const [r, , b] = lamp;
        expect(kind === "blue" ? b - r : r - b).toBeGreaterThan(40);
      }
    }
  }
}

async function blocked(page: Page, guides = 0) {
  await expect(page.locator("#reels")).toHaveAttribute("aria-busy", "true");
  await expect(
    page.locator(
      "#lever:disabled,#lowerPanel:disabled,#menu:disabled,.stops button:disabled",
    ),
  ).toHaveCount(6);
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "wait",
  );
  await page.keyboard.press("Space");
  await stopAll(page);
  await page.locator(".reel").first().dispatchEvent("click");
  await page.locator("#lowerPanel").dispatchEvent("click");
  await page.locator("#lever").dispatchEvent("click");
  await expect(page.locator(".spinning")).toHaveCount(0);
  // Only the reverse spin's own hint may light the glass.
  await expect(page.locator(".light-guide")).toHaveCount(guides);
}

for (const [kind, landing, line] of [
  ["bonus", judgeLanding.bonus, [[[0, 0]], [[0, 0]], [[0, 0]]]],
  [
    "double",
    judgeLanding.double,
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
  ["blue", judgeLanding.blue, [[[0, 3]], [[0, 3]], [[0, 3]]]],
] as const) {
  test(
    kind +
      "の判明レバーは無賭けで1回。逆回転後に実リールだけが7揃い、復元後の次レバーで進行",
    async ({ page }) => {
      const before = await ready(page, kind);
      const lit = kind === "blue" ? "moving" : "off";
      await landingLights(page, "off");
      await expectRun(page, false);
      await page.click("#lowerPanel");
      const frame = page.locator(".frame");
      await expectRun(page, kind === "blue");
      if (kind === "blue") {
        const positions = await page.evaluate(sweepPositions);
        expect(new Set(positions).size).toBe(3);
      }
      expect(await page.evaluate(display)).toMatchObject(dark);
      const view = page.locator("#judgeView");
      await expect(frame).toHaveAttribute("data-reveal", "align");
      await expect(view).toHaveAttribute("data-step", "align");
      await expect(page.locator(".reel").first()).toHaveCSS(
        "background-image",
        /linear-gradient\(rgb\(12, 23, 50\)/,
      );
      await expect(
        page.locator(".frame[data-seven], #judgeView[data-kind]"),
      ).toHaveCount(0);
      // Math.random is 0.945: a single lights green, a double red, and the
      // blue seven has no light guide.
      const glow = { bonus: "green", double: "red", blue: undefined }[kind];
      const guide = page.locator(".lcd > .light-guide");
      if (glow) await expect(guide).toHaveAttribute("data-tone", glow);
      else await expect(guide).toHaveCount(0);
      // Only the blue seven flashes through the earlier illustrations.
      const montage = page.locator(".lcd > .blue-montage");
      await expect(montage.locator("img")).toHaveCount(
        kind === "blue" ? 21 : 0,
      );
      if (kind === "blue") {
        const names = await montage
          .locator("img")
          .evaluateAll((all) =>
            all.map((img) => img.getAttribute("src")!.replace(/.*\//, "")),
          );
        expect(names.slice(-2)).toEqual(["prologue-sing.jpg", "session.jpg"]);
        for (const name of names)
          expect(name).not.toMatch(
            /^(st-|rush|stage-|drive|judge|live|cut-|encore|clear|bonus|wagakki)/,
          );
      }
      const entered = await saved(page);
      expect(entered.judge).toMatchObject({ step: "seven", kind });
      expect(entered.spin).toBeNull();
      expect(budget(entered)).toEqual(budget(before));
      const moves = await page.locator(".reel .strip").evaluateAll((strips) =>
        strips.map((strip) => {
          const motion = strip.getAnimations()[0]?.effect;
          if (!(motion instanceof KeyframeEffect))
            throw Error("No strip motion");
          // A pair at the same offset resets one complete lap while
          // keeping the DOM bounded. Count the ride, not just the strip.
          const frames = motion.getKeyframes();
          const wraps = frames.filter(
            (f, n) =>
              n > 0 && f.computedOffset === frames[n - 1].computedOffset,
          ).length;
          return {
            cells: strip.children.length,
            time: motion.getTiming().duration,
            travel: strip.children.length - 4 + wraps * 20,
          };
        }),
      );
      expect(moves).toHaveLength(3);
      for (const { cells, time, travel } of moves) {
        expect(cells).toBeGreaterThanOrEqual(24);
        expect(cells).toBeLessThanOrEqual(43);
        expect(time).toBe(landing);
        expect(landing).toBeGreaterThanOrEqual(1500);
        expect((1000 * travel) / (landing * 20)).toBeGreaterThanOrEqual(2.25);
      }
      await page.clock.runFor(landing - 1);
      await landingLights(page, "off");
      await blocked(page, glow ? 1 : 0);
      await expectRun(page, kind === "blue");
      await expect(frame).toHaveAttribute("data-reveal", "align");
      await expect(page.locator("#lowerPanel")).toBeDisabled();
      await expect(page.locator(".stops button:disabled")).toHaveCount(3);
      await page.clock.runFor(1);
      await expect(frame).toHaveAttribute("data-reveal", "seven");
      await expect(guide).toHaveCount(0);
      await expect(montage).toHaveCount(0);
      await landingLights(page, lit);
      await expect(frame).toHaveAttribute("data-seven", kind);
      await expect(view).toHaveAttribute("data-step", "seven");
      await expect(view).toHaveAttribute("data-kind", kind);
      expect(await windows(page)).toEqual(line);
      await expectRun(page, false);
      await expect(page.locator(".frame.flash")).toHaveCount(1);
      await sevenFlash(page, kind);
      await page.clock.runFor(lightSpan - 1);
      await landingLights(page, lit);
      await blocked(page);
      await expect(frame).toHaveAttribute("data-reveal", "seven");
      await expect(page.locator("#lowerPanel")).toBeDisabled();
      expect(await saved(page)).toEqual(entered);
      await page.clock.runFor(1);
      await landingLights(page, "off");
      await expect(page.locator("#lowerPanel")).toBeEnabled();
      await expect(
        page.locator(".frame.flash,.frame[data-reveal],#reels[aria-busy]"),
      ).toHaveCount(0);
      expect(await page.evaluate(display)).toMatchObject(dark);
      expect(await windows(page)).toEqual(line);
      expect(await saved(page)).toEqual(entered);
      await page.reload();
      await expect(
        page.locator(".frame[data-reveal], .light-guide, .spinning"),
      ).toHaveCount(0);
      await expect(view).toHaveAttribute("data-step", "seven");
      await expectRun(page, false);
      await landingLights(page, "off");
      expect(await page.evaluate(display)).toMatchObject(dark);
      expect(await windows(page)).toEqual(line);
      await page.click("#lowerPanel");
      const next = await saved(page);
      await landingLights(page, "off");
      expect(next.totalIn - entered.totalIn).toBe(entered.replay ? 0 : 3);
      expect(next.judge).toBeNull();
      await expect(page.locator(".frame[data-seven]")).toHaveCount(0);
      expect(next.spin?.stopped).toEqual([]);
      await expect(page.locator(".spinning")).toHaveCount(3);
      if (kind === "blue") {
        expect(next.amount).toMatchObject({ kind, games: 0, value: 0 });
        await expect(page.locator("#bonusStart")).toHaveCount(0);
        // Six guaranteed additions followed by the ending miss.
        for (let n = 0; n < 7 && (await saved(page)).amount; n++) {
          if (!(await saved(page)).spin) await page.click("#lowerPanel");
          await stopAll(page);
        }
        expect((await saved(page)).amountResult?.kind).toBe("blue");
        await expect(page.locator("#bonusStart")).toHaveCount(0);
        await page.click("#lowerPanel");
      } else {
        expect(next.amount).toBeNull();
        expect(next.left).toBe(kind === "double" ? 200 : 100);
        expect(next.games).toBe(entered.games);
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
  await expectRun(page, true);
  const savedSpin = await saved(page);
  expect(savedSpin.judge).toMatchObject({ step: "seven", kind: "blue" });
  await page.reload();
  await expect(page.locator(".frame[data-reveal], .spinning")).toHaveCount(0);
  await expect(page.locator(".frame")).toHaveAttribute("data-seven", "blue");
  await landingLights(page, "off");
  expect(await windows(page)).toEqual([[[0, 3]], [[0, 3]], [[0, 3]]]);
  await expectRun(page, false);
  expect(await page.evaluate(display)).toMatchObject(dark);
  await page.clock.runFor(6000);
  expect(await saved(page)).toEqual(savedSpin);
  await expect(page.locator("#lowerPanel")).toBeEnabled();
});

test("赤7の着地処理が遅れた場合も、実際に揃った瞬間から25回の点滅を確保する", async ({
  page,
}) => {
  await ready(page, "bonus");
  await page.click("#lowerPanel");
  // Deliberately starve the landing timer past its nominal finish.
  await page.clock.fastForward(judgeLanding.bonus + lightSpan + 40);
  const frame = page.locator(".frame.flash[data-seven=bonus]");
  await expect(frame).toHaveCount(1);
  expect(await page.evaluate(display)).toMatchObject({ lamps: 3 });
  await page.clock.runFor(lightSpan - 1);
  await blocked(page);
  await expect(frame).toHaveCount(1);
  await page.clock.runFor(1);
  await expect(frame).toHaveCount(0);
  await expect(page.locator("#lowerPanel")).toBeEnabled();
});
test("赤7ダブルの点滅中に再読込しても、二重のラインだけが静止して残り再課金しない", async ({
  page,
}) => {
  await ready(page, "double");
  await page.click("#lowerPanel");
  await page.clock.runFor(judgeLanding.double + 600);
  expect(await page.evaluate(display)).toMatchObject({ lamps: 5 });
  const before = await saved(page);
  const shape = await windows(page);
  await page.reload();
  await expect(page.locator(".frame")).toHaveAttribute("data-seven", "double");
  await expect(
    page.locator(".frame.flash,.frame[data-reveal],.spinning"),
  ).toHaveCount(0);
  expect(await page.evaluate(display)).toMatchObject(dark);
  expect(await windows(page)).toEqual(shape);
  await page.clock.runFor(lightSpan);
  expect(await saved(page)).toEqual(before);
  await expect(page.locator("#lowerPanel")).toBeEnabled();
});
test("青7は非表示中に虹と着地の点滅を止め、同じ時刻から再開", async ({
  page,
}) => {
  await ready(page, "blue");
  await page.click("#lowerPanel");
  await page.clock.runFor(750);
  await visibility(page, true);
  await page.clock.fastForward(8000);
  expect(await page.evaluate(border)).toMatchObject({
    spectrum: true,
    sweep: true,
    paused: true,
  });
  await landingLights(page, "off");
  await visibility(page, false);
  await page.clock.runFor(judgeLanding.blue - 750 - 1);
  await expectRun(page, true);
  await page.clock.runFor(1);
  await expectRun(page, false);
  await page.clock.runFor(100);
  await visibility(page, true);
  await page.clock.fastForward(8000);
  await landingLights(page, "paused");
  expect(await page.evaluate(display)).toMatchObject({
    paused: 3,
    bloomPaused: true,
  });
  await visibility(page, false);
  expect(await page.evaluate(display)).toMatchObject({ lamps: 3, paused: 0 });
  await landingLights(page, "moving");
  await page.clock.runFor(lightSpan - 100 - 1);
  await expect(page.locator("#lowerPanel")).toBeDisabled();
  await page.clock.runFor(1);
  await landingLights(page, "off");
  await expect(page.locator("#lowerPanel")).toBeEnabled();
  expect(await page.evaluate(display)).toMatchObject(dark);
});

for (const instant of ["align", "seven"]) {
  test(
    "青7の動き軽減を途中で切り替えても虹や点滅を再開せず、時間は保つ " +
      instant,
    async ({ page }) => {
      await ready(page, "blue");
      await page.click("#lowerPanel");
      await expectRun(page, true);
      const time = instant === "align" ? 300 : judgeLanding.blue + 130;
      await page.clock.runFor(time);
      const prior = await saved(page);
      if (instant === "seven")
        expect(await page.evaluate(display)).toMatchObject({
          white: true,
          lamps: 3,
        });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await landingLights(page, instant === "seven" ? "still" : "off");
      await expect(
        page.locator(".frame[data-judging],.frame[data-blue-run],.frame.flash"),
      ).toHaveCount(0);
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await expectRun(page, false);
      await page.clock.runFor(judgeLanding.blue + lightSpan - time - 1);
      await landingLights(page, "still");
      await expect(page.locator(".frame")).toHaveAttribute(
        "data-reveal",
        "seven",
      );
      expect(await page.evaluate(display)).toMatchObject(dark);
      await blocked(page);
      await page.clock.runFor(1);
      await expect(page.locator("#lowerPanel")).toBeEnabled();
      await landingLights(page, "off");
      expect(await saved(page)).toEqual(prior);
    },
  );
}

for (const mode of ["major", "off", "reduce"]) {
  test(
    "青7の軽量と動き軽減は静止枠、演出オフは消灯。3枚の位置は共通 " + mode,
    async ({ page }) => {
      const prior = await ready(page, "blue");
      if (mode === "reduce")
        await page.emulateMedia({ reducedMotion: "reduce" });
      else {
        await page.click("#menu");
        await page.selectOption("#moviesMode", mode);
        await page.click("#ok");
      }
      await page.click("#lowerPanel");
      if (mode === "major") {
        await expect(page.locator(".frame")).toHaveAttribute(
          "data-reveal",
          "align",
        );
        expect(await page.evaluate(border)).toMatchObject({
          spectrum: false,
          sweep: false,
        });
        await page.clock.runFor(judgeLanding.blue);
      } else {
        await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
      }
      await landingLights(page, mode === "off" ? "off" : "still");
      await expectRun(page, false);
      expect(await page.evaluate(display)).toMatchObject(dark);
      expect(await windows(page)).toEqual([[[0, 3]], [[0, 3]], [[0, 3]]]);
      if (mode !== "major")
        await expect(page.locator("#lowerPanel")).toBeEnabled();
      await page.clock.runFor(lightSpan - 1);
      await landingLights(page, mode === "off" ? "off" : "still");
      await page.clock.runFor(1);
      await landingLights(page, "off");
      await expect(page.locator("#lowerPanel")).toBeEnabled();
      expect(budget(await saved(page))).toEqual(budget(prior));
    },
  );
}

test("青7の着地直後に再読込しても左右と液晶枠は光り直さず、種類と残高を維持", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await ready(page, "blue");
  await page.click("#lowerPanel");
  await page.clock.runFor(judgeLanding.blue + 150);
  await landingLights(page, "moving");
  await checkPass(page);
  const before = await saved(page);
  await page.reload();
  await expect(page.locator("#judgeView")).toHaveAttribute("data-kind", "blue");
  await landingLights(page, "off");
  expect(await saved(page)).toEqual(before);
  await page.clock.runFor(lightSpan);
  await landingLights(page, "off");
  await expect(page.locator("#lowerPanel")).toBeEnabled();
});

test("青7の静止虹が残っていても加算レバーで即消灯し、再表示しない", async ({
  page,
}) => {
  await ready(page, "blue");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.click("#lowerPanel");
  await landingLights(page, "still");
  await expect(page.locator("#lowerPanel")).toBeEnabled();
  await page.click("#lowerPanel");
  await landingLights(page, "off");
  expect((await saved(page)).amount).toMatchObject({ games: 0, value: 0 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.clock.runFor(lightSpan);
  await landingLights(page, "off");
  await expect(page.locator(".spinning")).toHaveCount(3);
});
