import type { Page } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import type { FinalCut, GameState } from "../src/engine/types.ts";
import { expectedGain, observeTakes, readyTakes, playLog } from "./takes.ts";
import { expect, test } from "./fixtures.ts";
import { toggleAuto } from "./debug.ts";

const monitored = [
  "session",
  "buildUp",
  "reelStop",
  "impact",
  "hotCut",
] as const;
const watched = new Set<string>(monitored);
type Cue = (typeof monitored)[number];
async function sounds(page: Page, ...expected: Cue[]) {
  const trace = (await playLog(page)).filter(
    ({ key }) =>
      watched.has(key) ||
      key === "power" ||
      key === "skillUp" ||
      key === "excellent",
  );
  expect(trace.map((take) => take.key)).toEqual(expected);
  for (const [i, cue] of expected.entries()) {
    expect(trace[i].gain, cue).toBeCloseTo(expectedGain(cue), 5);
    if (cue !== "session") expect(trace[i].offset).toBe(0);
  }
}
async function ready(page: Page) {
  await readyTakes(page);
  await sounds(page);
}

const card = "#stStory > .st-last-cut";
const final = "#stStory[data-step=final]";
type Mode = GameState["moviesMode"] | "reduce";
async function setup(
  page: Page,
  cut: FinalCut,
  mode: Mode = "all",
  win = false,
  left: 1 | 2 = 1,
) {
  const s: GameState = {
    ...initial(),
    mode: "rush",
    phase: "main",
    at: 1,
    games: 84,
    left: 12,
    points: 125,
    track: "guitar",
    moviesMode: mode === "reduce" ? "all" : mode,
    hold: {
      total: win ? 6 : 5,
      left,
      part: -1,
      story: "answer",
      prize: "",
      pending: true,
      cut,
      ...(win ? { peak: 5, right: { floor: "bonus" } } : { peak: 4 }),
    },
  };
  await observeTakes(page);
  await page.addInitScript((state) => {
    Math.random = () => 0.98;
    if (!localStorage.getItem("melslot.v1"))
      localStorage.setItem(
        "melslot.v1",
        JSON.stringify({ s: state, sound: true, levels: {} }),
      );
  }, s);
  await page.emulateMedia({
    reducedMotion: mode === "reduce" ? "reduce" : "no-preference",
  });
  await page.setViewportSize({ width: 320, height: 568 });
  const now = Date.UTC(2026, 1, 1);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  await page.goto("/");
  await page.addStyleTag({
    content:
      ".st-last-cut,.st-last-cut * {animation-play-state:paused !important}",
  });
  await ready(page);
  await expect(page.locator("#stStory")).toHaveAttribute(
    "data-step",
    win && left === 1 ? "5" : "4",
  );
  await expect(page.locator(card)).toHaveCount(0);
  await page.keyboard.press("3");
  await sounds(page);
}

for (const [cut, order, mode, accent] of [
  ["none", "123", "all", null],
  ["normal", "231", "all", "impact"],
  ["red", "312", "all", "hotCut"],
  ["normal", "312", "major", "impact"],
  ["red", "123", "reduce", "hotCut"],
  ["red", "231", "off", null],
] as const) {
  test(
    mode +
      "の決着・" +
      cut +
      "。最初の有効停止" +
      order[0] +
      "だけカットインとSE",
    async ({ page }) => {
      const win = cut === "normal";
      await setup(page, cut, mode, win);
      const cues: Cue[] = ["buildUp"];
      const overlay = page.locator(card);
      await page.keyboard.down("Space");
      await page.keyboard.down("Space"); // The OS key repeat is not a second lever or a stop.
      await page.keyboard.up("Space");
      await expect(page.locator(final + " > b")).toHaveText("ラスト一音");
      await expect(page.locator(final + " > img.ready")).toBeVisible();
      await expect(page.locator(".lcd")).toHaveAttribute(
        "data-st-level",
        win ? "5" : "4",
      );
      await expect(overlay).toHaveCount(0);
      await expect(page.locator(".spinning")).toHaveCount(3);
      await sounds(page, ...cues);
      await page.keyboard.press(order[0]);
      cues.push("reelStop");
      if (accent) {
        cues.push(accent);
        const log = await playLog(page);
        const approach = log.find((take) => take.key === "buildUp");
        expect(approach?.stop).toBe(
          log.find((take) => take.key === accent)?.at,
        );
        expect(approach?.fade).toBeCloseTo(0.025, 2);
        await expect(overlay).toHaveAttribute("data-cut", cut);
        await expect(overlay).toBeVisible();
        await expect(overlay).toHaveCSS("pointer-events", "none");
        const face = cut === "red" ? "duo" : "string";
        await expect(overlay).toHaveAttribute("data-face", face);
        const sample = await overlay.evaluate((el) => {
          const moves = el.getAnimations({ subtree: true });
          for (const motion of moves) {
            motion.currentTime =
              Number(motion.effect!.getTiming().duration) / 2;
          }
          const style = getComputedStyle(
            el.querySelector(".last-slice")!,
            "::before",
          );
          return {
            still: el.hasAttribute("data-static"),
            moves: moves.length,
            portrait: style.backgroundImage,
            visible: getComputedStyle(el).opacity,
          };
        });
        expect(sample.portrait).toContain("/assets/cut-" + face + ".jpg");
        expect(sample.visible).toBe("1");
        expect(sample.still).toBe(mode !== "all");
        if (sample.still) expect(sample.moves).toBe(0);
        else expect(sample.moves).toBeGreaterThan(0);
      } else await expect(overlay).toHaveCount(0);
      await sounds(page, ...cues);
      await page.keyboard.press(order[0]);
      await expect(page.locator(".spinning")).toHaveCount(2);
      await sounds(page, ...cues);
      await page.keyboard.press(order[1]);
      await expect(overlay).toHaveCount(0);
      await sounds(page, ...cues, "reelStop");
      await page.keyboard.press(order[2]);
      await expect(page.locator("#suspense")).toBeVisible();
      await expect(overlay).toHaveCount(0);
      await sounds(page, ...cues, "reelStop", "reelStop");
      await page.reload();
      await ready(page);
      await expect(page.locator("#suspense")).toBeVisible();
      await expect(overlay).toHaveCount(0);
    },
  );
}

for (const [cut, accent] of [
  ["normal", "impact"],
  ["red", "hotCut"],
] as const) {
  test(
    "虹の昇格音と次の判定Gの" + cut + "カットイン音は別々に1回",
    async ({ page }) => {
      await setup(page, cut, "major", true, 2);
      const cues: Cue[] = ["impact"];
      await page.keyboard.press("Space");
      await expect(page.locator("#stStory")).toHaveAttribute("data-step", "5");
      await expect(page.locator(".lcd")).toHaveAttribute("data-st-level", "5");
      await sounds(page, ...cues);
      for (const key of "312") {
        await page.keyboard.press(key);
        cues.push("reelStop");
        await sounds(page, ...cues);
      }
      await page.keyboard.press("Space");
      await expect(page.locator(final)).toBeVisible();
      await expect(page.locator(".lcd")).toHaveAttribute("data-st-level", "5");
      cues.push("buildUp");
      await sounds(page, ...cues);
      await page.keyboard.press("2");
      await expect(page.locator(card)).toHaveAttribute("data-cut", cut);
      cues.push("reelStop", accent);
      await sounds(page, ...cues);
      await page.keyboard.press("2");
      await sounds(page, ...cues);
    },
  );
}

test("決着レバーと第1停止を別々に復元。操作済みの絵と音を再生しない", async ({
  page,
}) => {
  await setup(page, "red");
  await page.keyboard.press("Space");
  await sounds(page, "buildUp");
  await page.reload();
  await ready(page);
  await expect(page.locator(final)).toBeVisible();
  await page.keyboard.press("2");
  await expect(page.locator(card)).toHaveAttribute("data-cut", "red");
  await sounds(page, "reelStop", "hotCut");
  await page.click("#menu");
  await page.click("#ok");
  await expect(page.locator(card)).toHaveCount(0);
  await sounds(page, "reelStop", "hotCut");
  await page.reload();
  await ready(page);
  await expect(page.locator(card)).toHaveCount(0);
  await page.keyboard.press("2");
  await sounds(page);
  await page.keyboard.press("1");
  await expect(page.locator(card)).toHaveCount(0);
  await sounds(page, "reelStop");
});

test("オートの最終Gは決着音だけを鳴らし、赤のカットと追加SEを挟まない", async ({
  page,
}) => {
  await setup(page, "red");
  await toggleAuto(page);
  await page.clock.fastForward(5000);
  await expect(page.locator(final)).toBeVisible();
  await sounds(page, "buildUp");
  await page.clock.fastForward(5000);
  await expect(page.locator(".spinning")).toHaveCount(2);
  await expect(page.locator(card)).toHaveCount(0);
  await sounds(page, "buildUp", "reelStop");
});

for (const audio of ["mute", "fx"] as const) {
  test(
    audio + "で虹から判定へ。解除後も昇格・決着・カットイン音が遅れて鳴らない",
    async ({ page }) => {
      await setup(page, "normal", "major", true, 2);
      async function configure(zero: boolean) {
        if (audio === "mute") return page.click("#sound");
        await page.click("#menu");
        await page.fill("#fx", zero ? "0" : "70");
        await page.click("#ok");
      }
      await configure(true);
      await page.keyboard.press("Space");
      await expect(page.locator("#stStory")).toHaveAttribute("data-step", "5");
      await expect(page.locator(".lcd")).toHaveAttribute("data-st-level", "5");
      await sounds(page);
      for (const key of "213") await page.keyboard.press(key);
      await sounds(page);
      await page.keyboard.press("Space");
      await expect(page.locator(final)).toBeVisible();
      await page.keyboard.press("1");
      await expect(page.locator(card)).toHaveAttribute("data-cut", "normal");
      await sounds(page);
      await configure(false);
      await sounds(page);
      await page.keyboard.press("2");
      await expect(page.locator(card)).toHaveCount(0);
      await sounds(page, "reelStop");
    },
  );
}
