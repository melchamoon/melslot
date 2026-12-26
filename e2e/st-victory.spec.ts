import { addSaveInitScript } from "./save-script.ts";
import type { Page } from "@playwright/test";
import { initial, start } from "../src/engine/game.ts";
import { symbolAt } from "../src/engine/reels.ts";
import type { GameState } from "../src/engine/types.ts";
import { aimReel, stopReelAt } from "./aim-reel.ts";
import { finishReveal } from "./award-controls.ts";
import { expect, test } from "./fixtures.ts";

const badge = "#stStory[data-step=v] .st-v";
const metal = ".st-v-metal";
type Phase = "intro" | "main" | "st";

async function arrive(
  page: Page,
  phase: Phase,
  roll: number,
  options: Partial<GameState> = {},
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
  s.centers = s.positions.map((p, i) => symbolAt(i, p));
  // Load an actual unforced spin. Both test routes can have the same
  // hidden winning story, but only an earned V may announce it on stop 3.
  expect(start(s, "", () => roll)).toBe(true);
  await page.setViewportSize({ width: 320, height: 568 });
  await addSaveInitScript(
    page,
    (saved) => {
      Math.random = () => 0.98;
      if (!localStorage.getItem("melslot.v3"))
        window.testSave.setItem(
          "melslot.v3",
          JSON.stringify({ s: saved, levels: {}, sound: false }),
        );
    },
    s,
  );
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
  return s.spin!.rush!.hold!;
}

async function held(page: Page) {
  const frame = page.locator(badge);
  await expect(frame).toBeVisible();
  await expect(frame).toHaveText("");
  await expect(
    frame.getByRole("img", { name: "V", exact: true }),
  ).toBeVisible();
  await expect(frame.locator(".st-v-medal")).toHaveCSS("stroke", "none");
  await expect(frame).toHaveCSS("pointer-events", "none");
  await expect(page.locator("#stStory > b")).toBeEmpty();
  await expect(page.locator(".lcd")).not.toHaveAttribute("data-st-level", /.+/);
  await expect(page.locator(".lyric")).toBeEmpty();
  await expect(
    page.locator(
      ".st-moment,#stLamps:visible,#awardArt:visible,#judgeView:visible,.light-guide",
    ),
  ).toHaveCount(0);
  await expect(page.locator("#points")).toBeHidden();
}

for (const [phase, cause, roll, order, showOn] of [
  ["intro", "ドラムのチェリー", 0.00809, "123", 1],
  ["main", "ギターのスイカ", 0.01409, "213", 2],
  ["st", "ドラムのチェリー", 0.00809, "231", 3],
  ["main", "強セッション目", 0.001, "123", 3],
] as const) {
  test(
    phase +
      "の" +
      cause +
      "は停止" +
      showOn +
      "で金V。羽と反射が走り、ポイントは隠れる",
    async ({ page }, info) => {
      const hold = await arrive(page, phase, roll);
      for (const key of order.slice(0, showOn)) {
        await expect(page.locator(metal)).toHaveCount(0);
        if (key === "1") await aimReel(page, 0);
        else await page.keyboard.press(key);
      }
      expect(hold).toMatchObject({ guaranteed: true });
      expect([2, 3, 4]).toContain(hold.total);
      expect(hold.left).toBe(hold.total);
      expect(hold.peak).toBe(hold.total === 2 ? 1 : hold.total);
      await held(page);
      const card = page.locator(badge);
      await expect(card).toHaveAttribute("data-strike", "");
      const visual = await card.evaluate((node) => {
        const moves = node.getAnimations({ subtree: true });
        const read = (time: number) => {
          for (const move of moves) move.currentTime = time;
          const get = (part: string) => node.querySelector(".st-v-" + part)!;
          return [
            "metal",
            "wing-left",
            "wing-right",
            "reflection",
            "stage",
          ].map((part) =>
            part === "stage"
              ? getComputedStyle(get(part)).clipPath
              : getComputedStyle(get(part)).transform,
          );
        };
        return [read(0), read(400)];
      });
      for (const [i, value] of visual[0].entries())
        expect(visual[1][i]).not.toBe(value);
      await page
        .locator(".lcd")
        .screenshot({ path: info.outputPath(phase + "-v.png") });
      if (phase === "intro") {
        await page.reload();
        await held(page);
        await expect(page.locator(".spinning")).toHaveCount(2);
        await expect(card).not.toHaveAttribute("data-strike", "");
      }
      for (const key of order.slice(showOn)) {
        await page.keyboard.press(key);
        await held(page);
      }
      await page.keyboard.press("b");
      await expect(page.locator("#lowerPanel")).toHaveAttribute(
        "data-action",
        "start",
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
        await expect(card.locator(".st-v-gold")).toHaveAttribute(
          "href",
          /st-v-gold\.webp$/,
        );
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
      ).toHaveText("HOLD");
      await expect(page.locator(".lcd")).toHaveAttribute("data-st-level", "1");
    },
  );
}

test("内部当選済みでもV対応でないリプレイは金Vを出さない", async ({ page }) => {
  const hold = await arrive(page, "main", 0.098);
  for (const key of "213") await page.keyboard.press(key);
  expect(hold).toMatchObject({ right: { floor: "bonus" } });
  expect(hold.guaranteed).toBeUndefined();
  await expect(page.locator("#stStory")).toBeHidden();
  await page.keyboard.press("Space");
  await expect(page.locator(metal)).toHaveCount(0);
  await finishReveal(page, "paused");
  await expect(page.locator("#stStory")).toHaveAttribute("data-step", "1");
  await expect(page.locator("#stStory[data-v]")).toHaveCount(0);
});

test("金Vの画像を読めない場合も代替絵を表示する", async ({ page }) => {
  await page.route("**/st-victory.jpg", (route) => route.abort());
  await page.route("**/st-v-gold.webp", (route) => route.abort());
  await arrive(page, "st", 0.00809);
  await aimReel(page, 0);
  await held(page);
  const card = page.locator(badge);
  await expect(card.locator(".st-v-fallback")).toBeVisible();
  await expect(card.locator(".st-v-stage")).toHaveCSS(
    "background-image",
    /st-duet\.jpg/,
  );
});

for (const [phase, role, roll, positions] of [
  ["intro", "チェリー", 0.00809, [6, 0, 10]],
  ["main", "スイカ", 0.01409, [10, 14, 2]],
] as const) {
  test(
    role + "を左で取りこぼしても金Vなしでチャージの枠が上限まで進む",
    async ({ page }) => {
      const entry = await arrive(page, phase, roll, {
        positions: [...positions],
      });
      await stopReelAt(page, 0, 0);
      await expect(page.locator(badge)).toHaveCount(0);
      for (const key of "23") {
        await page.keyboard.press(key);
        await expect(page.locator(badge)).toHaveCount(0);
      }
      await page.reload();
      await expect(page.locator(badge)).toHaveCount(0);
      await page.keyboard.press("b");
      await page.keyboard.press("Space");
      await finishReveal(page, "paused");
      await expect(page.locator("#stStory > b")).toHaveText("HOLD");
      for (let turn = 1; turn < entry.total!; turn++) {
        for (const key of "123") await page.keyboard.press(key);
        if (turn === entry.total! - 1)
          await expect(page.locator(".lcd")).toHaveAttribute(
            "data-st-level",
            String(entry.total === 2 ? 1 : entry.total),
          );
        for (const key of ["b", "Space"]) await page.keyboard.press(key);
      }
      await expect(page.locator("#stStory")).toHaveAttribute(
        "data-step",
        "final",
      );
      await expect(page.locator(".lcd")).toHaveAttribute(
        "data-st-level",
        String(entry.total === 2 ? 1 : entry.total),
      );
    },
  );
}
