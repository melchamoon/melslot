import type { Page } from "@playwright/test";
import { initial, start } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import { finishReveal } from "./award-controls.ts";
import { expect, test } from "./fixtures.ts";

const badge = "#stStory[data-step=v] .st-v";
const metal = ".st-v-metal";
type Phase = "intro" | "main" | "st";

async function arrive(
  page: Page,
  phase: Phase,
  roll: number,
  options: Partial<Pick<GameState, "manualBet" | "moviesMode">> = {},
) {
  const s: GameState = {
    ...initial(),
    mode: "rush",
    phase,
    games: 80,
    at: 1,
    left: 4,
    points: 998,
    track: phase === "main" ? "guitar" : "drum",
    ...options,
  };
  // Load an actual unforced spin. Both test routes can have the same
  // hidden winning story, but only an earned V may announce it on stop 3.
  expect(start(s, "", () => roll)).toBe(true);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript((saved) => {
    Math.random = () => 0.98;
    if (!localStorage.getItem("melslot.v2"))
      localStorage.setItem(
        "melslot.v2",
        JSON.stringify({ s: saved, levels: {}, sound: false }),
      );
  }, s);
  const now = Date.UTC(2026, 2, 1);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.addStyleTag({
    content: `
    .st-v, .st-v::before, .st-v * {
      animation-play-state: paused !important;
    }`,
  });
  await expect(page.locator(".spinning")).toHaveCount(3);
  await page.keyboard.press("2");
  await page.keyboard.press("1");
  await expect(page.locator(metal)).toHaveCount(0);
  await page.keyboard.press("3");
  return s.spin!.rush!.hold!;
}

async function held(page: Page) {
  const frame = page.locator(badge);
  await expect(frame).toBeVisible();
  await expect(frame).toHaveText("V確定");
  await expect(frame.locator(".st-v-medal")).toHaveCSS("stroke", "none");
  await expect(frame).toHaveCSS("pointer-events", "none");
  await expect(page.locator("#stStory > b")).toBeEmpty();
  await expect(page.locator(".lcd")).not.toHaveAttribute("data-st-level", /.+/);
  await expect(page.locator(".lyric")).toBeEmpty();
  await expect(
    page.locator(
      ".st-moment,#skills:visible,#awardArt:visible,#judgeView:visible,.light-guide",
    ),
  ).toHaveCount(0);
  await expect(page.locator("#points b")).toBeVisible();
}

for (const [phase, cause, roll] of [
  // A fraction of .9 inside the V cell selects the rainbow. The middle
  // cherry takes its colour from the game count instead.
  ["intro", "ドラムのチェリー", 0.00809],
  ["main", "ギターのスイカ", 0.01409],
  ["st", "中段チェリー", 0.00001],
] as const) {
  test(
    phase +
      "の" +
      cause +
      "は第3停止で金V。羽と反射が走り、文字と残高は離れている",
    async ({ page }, info) => {
      const hold = await arrive(page, phase, roll, { manualBet: true });
      expect(hold).toMatchObject({ story: "unison", guaranteed: true });
      expect(hold.total).toBe(hold.peak! + 1);
      expect(hold.left).toBe(hold.total);
      if (phase !== "st") expect(hold.peak).toBe(5);
      await held(page);
      const card = page.locator(badge);
      await expect(card).toHaveAttribute("data-strike", "");
      const visual = await card.evaluate((node) => {
        const moves = node.getAnimations({ subtree: true });
        const read = (time: number) => {
          for (const move of moves) move.currentTime = time;
          const get = (part: string) => node.querySelector(".st-v-" + part)!;
          const plate = get("cartouche").getBoundingClientRect();
          const label = get("caption").getBoundingClientRect();
          const meter = document
            .querySelector("#points b")!
            .getBoundingClientRect();
          const bar = document
            .querySelector("#points span")!
            .getBoundingClientRect();
          const safe =
            label.left > plate.left &&
            label.right < plate.right &&
            label.top > plate.top &&
            label.bottom < plate.bottom &&
            plate.right < meter.left &&
            plate.bottom < bar.top;
          const transforms = [
            "metal",
            "wing-left",
            "wing-right",
            "reflection",
            "stage",
          ].map((part) => getComputedStyle(get(part)).transform);
          return { safe, transforms };
        };
        return [read(0), read(400), read(1060)];
      });
      expect(visual.map((frame) => frame.safe)).toEqual([true, true, true]);
      for (const [i, value] of visual[0].transforms.entries())
        expect(visual[1].transforms[i]).not.toBe(value);
      await page
        .locator(".lcd")
        .screenshot({ path: info.outputPath(phase + "-v.png") });
      await page.keyboard.press("Space");
      await expect(page.locator("#lowerPanel")).toHaveAttribute(
        "data-action",
        "lever",
      );
      await held(page);
      if (phase === "intro") {
        await page.click("#menu");
        await page.click("#ok");
        await held(page);
        await expect(card).not.toHaveAttribute("data-strike", "");
        await page.reload();
        await held(page);
        await expect(card).not.toHaveAttribute("data-strike", "");
        await expect(card.locator(".st-v-stage img")).toBeVisible();
      }
      await page.keyboard.press("Space");
      await expect(page.locator(".light-guide")).toHaveAttribute(
        "data-tone",
        "silver",
      );
      await expect(card).not.toHaveAttribute("data-strike", "");
      await expect(card).toBeVisible();
      await finishReveal(page, "paused");
      await expect(page.locator(metal)).toHaveCount(0);
      await expect(
        page.locator("#stStory[data-step='1'][data-v] > b"),
      ).toHaveText("最後のユニゾン");
      await expect(page.locator(".lcd")).toHaveAttribute("data-st-level", "1");
    },
  );
}

test("内部当選済みでもV対応でないリプレイは金Vを出さない", async ({ page }) => {
  const hold = await arrive(page, "main", 0.098);
  expect(hold).toMatchObject({ story: "unison", right: { floor: "bonus" } });
  expect(hold.guaranteed).toBeUndefined();
  await expect(page.locator("#stStory")).toBeHidden();
  await page.keyboard.press("Space");
  await expect(page.locator(metal)).toHaveCount(0);
  await finishReveal(page, "paused");
  await expect(page.locator("#stStory")).toHaveAttribute("data-step", "1");
  await expect(page.locator("#stStory[data-v]")).toHaveCount(0);
});

for (const mode of ["off", "major", "reduce"] as const) {
  test(
    mode +
      "では強セッション目の金Vを静かに表示。代替絵でも操作に待ちを入れない",
    async ({ page }) => {
      await page.route("**/st-victory.jpg", (route) => route.abort());
      if (mode === "reduce")
        await page.emulateMedia({ reducedMotion: "reduce" });
      await arrive(page, "st", 0.001, {
        moviesMode: mode === "reduce" ? "all" : mode,
      });
      await held(page);
      const card = page.locator(badge);
      await expect(card.locator(".st-v-stage")).toHaveCSS(
        "background-image",
        /st-duet\.jpg/,
      );
      await expect(card).not.toHaveAttribute("data-strike", "");
      expect(
        await card.evaluate(
          (node) => node.getAnimations({ subtree: true }).length,
        ),
      ).toBe(0);
      await page.keyboard.press("Space");
      if (mode === "major") await finishReveal(page, "paused");
      await expect(page.locator(metal)).toHaveCount(0);
      await expect(page.locator(".spinning")).toHaveCount(3);
    },
  );
}
