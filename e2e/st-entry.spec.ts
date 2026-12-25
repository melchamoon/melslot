import { addSaveInitScript } from "./save-script.ts";
import type { Page } from "@playwright/test";
import { expectCentered, passEntryTitle } from "./entry-title.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import { finishReveal } from "./award-controls.ts";
import { forceNext } from "./debug.ts";
import { enterBonus } from "./bonus-entry.ts";
import { expect, test } from "./fixtures.ts";

type Phase = "intro" | "main" | "st";
const read = (page: Page): Promise<GameState> =>
  page.evaluate(() => JSON.parse(window.testSave.getItem("melslot.v3")!).s);
const pull = (page: Page) => page.keyboard.press("Space");

// A set entry shows its title first. The reels turn once it ends.
async function halt(page: Page, order = "312") {
  for (const key of order) await page.keyboard.press(key);
}

function rush(phase: Phase): GameState {
  return {
    ...initial(),
    mode: "rush",
    phase,
    games: 80,
    at: 1,
    left: 7,
    track: "drum",
  };
}

// Start just before the last payment. Use a real ST lamp roll and open the
// actual gift in the browser rather than pre-lighting the corresponding lamp.
function lastPayment(phase: "intro" | "main", draw: number, level: number) {
  const s = initial();
  const opening = phase === "intro";
  if (opening) {
    // The card of the award settles first. Then the points count.
    for (const flag of ["at", "miss"] as const) {
      expect(start(s, flag, () => 0.25)).toBe(true);
      for (const i of [0, 1, 2]) stop(s, i);
    }
    // The next strong role reaches only the red gift at 200pt.
    s.points = 100;
  } else {
    // A seven won in the prologue returns to a full 50G main set.
    Object.assign(s, { mode: "rush", phase: "intro", left: 20, track: "drum" });
    enterBonus(s, "bonus");
    if (level === 2) {
      expect(start(s, "strong", () => draw)).toBe(true);
      for (const i of [0, 1, 2]) stop(s, i);
    }
  }
  s.left = 15;
  expect(start(s, "strong", () => draw)).toBe(true);
  for (const i of [0, 1, 2]) stop(s, i);
  expect(start(s, "bell", () => 0.5)).toBe(true);
  return s;
}

async function load(page: Page, seed: GameState) {
  await addSaveInitScript(
    page,
    (s) => {
      // Above every old partial entry threshold, and outside every non-V win.
      Math.random = () => 0.98;
      if (!localStorage.getItem("melslot.v3"))
        window.testSave.setItem(
          "melslot.v3",
          JSON.stringify({ s, sound: false, levels: {} }),
        );
    },
    seed,
  );
  const epoch = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: epoch });
  await page.clock.pauseAt(epoch + 60000);
  await page.goto("/");
  if (seed.spin) {
    await expect(page.locator(".spinning")).toHaveCount(3);
    for (const i of seed.spin.nav ?? [0, 1, 2])
      await page.keyboard.press(String(i + 1));
  }
}

for (const [phase, role, part, draw, level] of [
  ["intro", "replay", 0, 0.12, 1],
  ["main", "chance", 3, 0.999, 1],
  ["main", "replay", 0, 0.12, 2],
  ["st", "chance", 3, 0, 1],
  ["st", "melon", 2, 0, 1],
  ["st", "cherry", 1, 0, 1],
] as const) {
  test(
    phase + "の点灯役 " + role + " は必ず発展し、V対応時だけ第3停止で確定",
    async ({ page }) => {
      const seed =
        phase === "st" ? rush(phase) : lastPayment(phase, draw, level);
      if (role === "cherry") seed.track = "guitar";
      if (phase === "st" && role === "chance") seed.upper = true;
      await load(page, seed);
      const initialLeft = phase === "intro" ? 20 : phase === "main" ? 50 : 7;
      const before = await read(page);
      expect(before).toMatchObject({ mode: "rush", phase, left: initialLeft });
      if (phase === "main")
        await expect(page.locator("#gifts .chest")).toBeVisible();
      await forceNext(page, role);
      if (phase !== "st") await page.keyboard.press("b");
      if (phase === "main") await expect(page.locator("#gifts")).toBeHidden();
      await pull(page);
      if (phase === "intro") {
        const title = page.locator("#encoreStart > strong");
        await expect(title).toHaveText("ライブRUSH！");
        await expect(title).toHaveCSS("flex-direction", "column");
        await expectCentered(page);
        await expect(page.locator(".lyric")).toBeHidden();
      }
      await passEntryTitle(page);
      const medal = page.locator("#stStory[data-step=v] .st-v");
      const lamp = page.locator('#stLamps [data-part="' + part + '"]');
      await expect(lamp).toBeVisible();
      await expect(lamp).toHaveAttribute("data-level", String(level));
      await expect(page.locator(".lyric")).toBeVisible();
      await expect(page.locator(".lyric")).toHaveCSS(
        "color",
        level === 2 ? "rgb(181, 30, 43)" : "rgb(20, 36, 63)",
      );
      expect((await read(page)).spin?.role).toBe(role);
      await halt(page, "31");
      await expect(medal).toHaveCount(0);
      await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
      expect((await read(page)).hold).toBeNull();
      await halt(page, "2");
      const trigger = await read(page);
      expect(trigger.left).toBe(initialLeft);
      expect(trigger.hold).toMatchObject({ part });
      expect(!!trigger.hold?.guaranteed).toBe(level === 2);
      expect(!!trigger.hold?.right).toBe(level === 2);
      expect(trigger.verdict).toBeNull();
      if (level === 2)
        await expect(
          medal.getByRole("img", { name: "V", exact: true }),
        ).toBeVisible();
      else await expect(page.locator("#stStory")).toBeHidden();
      await expect(
        page.locator(".frame[data-reveal],.light-guide"),
      ).toHaveCount(0);

      await pull(page);
      await expect(page.locator(".frame[data-chance]")).toHaveAttribute(
        "data-reveal",
        "align",
      );
      await expect(
        page.locator(".light-guide[data-tone=silver]"),
      ).toBeVisible();
      const episode = page.locator(".st-episode");
      await expect(episode).toBeHidden();
      await finishReveal(page, "paused");
      await expect(episode).toBeVisible();
      const gauge = page.locator(".st-gauge");
      await expect(gauge).toBeVisible();
      await expect(gauge.locator(".lit")).toHaveCount(0);
      await expect(page.locator("#stStory")).toHaveAttribute("data-step", "1");
      await expect(page.locator(".lcd")).toHaveAttribute(
        "data-st-level",
        trigger.hold!.total === 2 ? String(trigger.hold!.peak) : "1",
      );
      await expect(page.locator("#stStory[data-v]")).toHaveCount(
        level === 2 ? 1 : 0,
      );
      expect((await read(page)).totalIn).toBe(
        trigger.totalIn + (role === "replay" ? 0 : 3),
      );
      if (level === 2) {
        expect(trigger.hold?.guaranteed).toBe(true);
        expect([2, 3, 4]).toContain(trigger.hold!.total);
        return;
      }

      for (let n = 2; n < trigger.hold!.total!; n++) {
        await halt(page);
        if (n === 2) await expect(episode).toBeVisible();
        await pull(page);
        await expect(episode).toBeHidden();
        await expect(gauge.locator(".lit")).toHaveCount((n - 1) * 8 + 1);
      }
      await halt(page);
      if (trigger.hold!.total === 2) await expect(episode).toBeVisible();
      expect((await read(page)).left).toBe(initialLeft);
      await pull(page);
      await expect(episode).toBeHidden();
      await expect(gauge).toBeHidden();
      await expect(page.locator(".st-episode-stage")).toBeVisible();
      await expect(page.locator("#stStory")).toHaveAttribute(
        "data-step",
        "final",
      );
      await halt(page);
      const result = await read(page);
      expect(result.verdict).toMatchObject({ won: false, kind: "hold" });
      // The failure card's game spends that one game at its third stop.
      expect(result.left).toBe(initialLeft);
      expect(result.stLamps).toEqual(before.stLamps);
      await expect(page.locator("#suspense")).toBeVisible();
      await pull(page);
      await expect(page.locator("#failure")).toContainText("チャレンジ失敗");
      await expect(
        page.locator(".frame[data-reveal],.light-guide"),
      ).toHaveCount(0);
      await halt(page);
      if ((await read(page)).hold?.pursuit) {
        await pull(page);
        await halt(page);
      }
      expect((await read(page)).left).toBe(initialLeft - 1);
    },
  );
}

for (const phase of ["intro", "main", "st"] as const) {
  test(
    phase + "のベル・ハズレと、初回・前半の消灯中のリプレイ・弱役の非発展",
    async ({ page }) => {
      await load(page, rush(phase));
      const roles =
        phase === "st"
          ? ["bell", "miss"]
          : ["replay", "chance", "bell", "miss"];
      let left = 7;
      for (const role of roles) {
        await forceNext(page, role);
        await pull(page);
        if (role === "chance" || role === "replay")
          await expect(
            page.locator(
              '#stLamps [data-part="' + (role === "replay" ? 0 : 3) + '"]',
            ),
          ).toHaveAttribute("data-level", "0");
        await halt(page);
        expect(await read(page)).toMatchObject({
          left: --left,
          hold: null,
          verdict: null,
        });
        await expect(page.locator("#stStory")).toBeHidden();
      }
      await pull(page);
      await expect(page.locator(".spinning")).toHaveCount(3);
      await expect(
        page.locator(".frame[data-reveal],.light-guide"),
      ).toHaveCount(0);
    },
  );
}
