import { addSaveInitScript } from "./save-script.ts";
import type { Page } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import { forceDetails, forceNext } from "./debug.ts";
import { passEntryTitle } from "./entry-title.ts";
import { test, expect } from "./fixtures.ts";

test.use({ viewport: { width: 320, height: 650 } });

const cut = "#encoreStart";
const bad = ".light-guide, .frame[data-reveal], main.rainbow";
const lever = (page: Page) => page.keyboard.press("Space");

async function halt(page: Page, keys = "231") {
  for (const key of keys) await page.keyboard.press(key);
}

// Count each insertion even if an immediate stop removes it in the same frame.
test.beforeEach(async ({ page }) => {
  await page.addInitScript((selector) => {
    Math.random = () => 0.98;
    new MutationObserver((records) => {
      for (const record of records)
        for (const node of record.addedNodes) {
          if (node instanceof HTMLElement && node.matches(selector)) {
            const root = document.documentElement.dataset;
            root.cuts = String(Number(root.cuts ?? 0) + 1);
          }
        }
    }).observe(document, { childList: true, subtree: true });
  }, cut);
});

async function win(page: Page) {
  await page.goto("/");
  await forceDetails(page, "extra", {
    result: "now",
    role: "miss",
    game: "4",
  });
  await lever(page);
  await halt(page);
  await expect(page.locator("#suspense")).toBeHidden();
  await expect(page.locator(cut)).toHaveCount(0);
  await forceNext(page, "miss");
}

test("和楽器成功の告知は成功画だけ。停止・復元後の次のレバーで上位開演", async ({
  page,
}) => {
  // The outgoing still keeps the painted words, not only their dark outline.
  await page.addInitScript(() => {
    new MutationObserver((records) => {
      for (const record of records)
        for (const node of record.addedNodes) {
          if (!(node instanceof HTMLElement) || !node.matches(".scene-cut"))
            continue;
          if (!node.querySelector(".session-success text")) continue;
          document.documentElement.dataset.star = "yes";
          // Chrome may serialize one clip per gradient layer ("text, text").
          const letters = [...node.querySelectorAll("span")].filter(
            (e) =>
              e.style.backgroundImage.includes("linear-gradient") &&
              e.style.backgroundClip
                .split(",")
                .every((clip) => clip.trim() === "text"),
          );
          document.documentElement.dataset.letters = letters
            .map((e) => e.textContent)
            .join("|");
        }
    }).observe(document, { childList: true, subtree: true });
  });
  await win(page);
  const card = page.locator('#awardArt[data-kind="upper"]');

  await page.click("#lowerPanel");
  await expect(page.locator(".light-guide")).toBeVisible();
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0, {
    timeout: 8000,
  });
  await expect(page.locator("#count")).toHaveText("残り 50 G");
  await expect(card.locator("span")).toHaveText("上位ライブRUSH確定");
  await expect(card.locator("b")).toHaveText("セッション成功");
  await expect(card.locator(".gold-letters")).toHaveCount(0);
  await expect(card.locator("> .session-success")).toHaveCount(1);
  await expect(page.locator(cut)).toHaveCount(0);
  await expect(card.locator("img")).toHaveAttribute("src", /wa-win\.jpg$/);
  await expect(page.locator(bad)).toHaveCount(0);
  await halt(page, "3");
  await expect(page.locator(".spinning")).toHaveCount(2);
  await halt(page, "12");
  await expect(page.locator(cut)).toHaveCount(0);
  await expect(card).toBeVisible();
  await expect(page.locator("html")).not.toHaveAttribute("data-cuts");
  await page.reload();
  await expect(card).toHaveAttribute("data-restored");
  await expect(card.locator("b")).toBeVisible();
  await expect(card.locator("b")).toHaveText("セッション成功");
  await expect(card.locator(".gold-letters")).toHaveCount(0);
  await expect(page.locator("html")).not.toHaveAttribute("data-cuts");
  await lever(page);
  await expect(card).toBeHidden();
  await expect(page.locator("#encoreStart")).toHaveText("超ライブRUSH！");
  await expect(page.locator("html")).toHaveAttribute("data-cuts", "1");
  await expect(page.locator("html")).toHaveAttribute("data-star", "yes");
  await expect(page.locator("html")).toHaveAttribute(
    "data-letters",
    "上位ライブRUSH確定",
  );
});

async function beforeEncore(page: Page, upper: boolean) {
  const state = {
    ...initial(),
    mode: "rush",
    phase: "main",
    left: 1,
    games: 80,
    at: 1,
    upper,
  };
  await addSaveInitScript(
    page,
    (s) => {
      if (!localStorage.getItem("melslot.v3"))
        window.testSave.setItem(
          "melslot.v3",
          JSON.stringify({ s, levels: {}, sound: false }),
        );
    },
    state,
  );
  await page.goto("/");
  await page.keyboard.press("b");
  await lever(page);
  await halt(page);
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "start",
  );
  await page.keyboard.press("b");
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "start",
  );
  await expect(page.locator("html")).not.toHaveAttribute("data-cuts");
}
for (const upper of [false, true])
  test(
    (upper ? "上位" : "通常") + "のアンコールは新しい10Gのレバーで一度開演",
    async ({ page }) => {
      await beforeEncore(page, upper);
      const entry = await page.locator("#lowerPanel").evaluate((el) => {
        if (!(el instanceof HTMLButtonElement)) throw Error("Lower panel");
        el.click();
        const card = document.querySelector<HTMLElement>("#encoreStart");
        return {
          phase: card?.dataset.phase,
          tier: card?.dataset.tier,
          title: card?.textContent,
          clicks: card && getComputedStyle(card).pointerEvents,
          folds: card && getComputedStyle(card, "::before").animationName,
        };
      });
      expect(entry).toEqual({
        phase: "st",
        tier: upper ? "upper" : "regular",
        title: "アンコール開演！",
        clicks: "none",
        folds: "encore-wings",
      });
      await expect(page.locator("#count")).toHaveText("残り 10 G");
      await expect(page.locator(bad)).toHaveCount(0);
      await expect(page.locator(".spinning")).toHaveCount(0);
      await expect(page.locator(".spinning")).toHaveCount(3);
      await halt(page, "2");
      await expect(page.locator(".spinning")).toHaveCount(2);
      await page.click("#menu");
      await page.click("#ok");
      await expect(page.locator(cut)).toHaveCount(0);
      await expect(page.locator("html")).toHaveAttribute("data-cuts", "1");
      await page.reload();
      await expect(page.locator(".spinning")).toHaveCount(2);
      await halt(page, "13");
      await lever(page);
      await lever(page);
      await expect(page.locator("#count")).toHaveText("残り 9 G");
      await expect(page.locator("html")).not.toHaveAttribute("data-cuts");
    },
  );

for (const [phase, upper, left] of [
  ["intro", false, 20],
  ["main", false, 50],
  ["main", true, 50],
] as const) {
  test(
    (upper ? "上位" : "通常") +
      left +
      "GのSTは先頭レバーだけで開演。BET・停止・残りG復帰は開演しない",
    async ({ page }) => {
      const state = {
        ...initial(),
        mode: "rush",
        phase,
        left,
        upper,
        games: 80,
        at: 1,
      };
      await addSaveInitScript(
        page,
        (s) => {
          if (!localStorage.getItem("melslot.v3"))
            window.testSave.setItem(
              "melslot.v3",
              JSON.stringify({ s, sound: false, levels: {} }),
            );
        },
        state,
      );
      await page.goto("/");
      await page.keyboard.press("b");
      await expect(page.locator("html")).not.toHaveAttribute("data-cuts");
      const entry = await page.locator("#lowerPanel").evaluate((panel) => {
        if (!(panel instanceof HTMLButtonElement)) throw Error("Lower panel");
        panel.click();
        const card = document.querySelector<HTMLElement>("#encoreStart");
        return {
          phase: card?.dataset.phase,
          tier: card?.dataset.tier,
          title: card?.textContent,
        };
      });
      expect(entry).toEqual({
        phase,
        tier: upper ? "upper" : "regular",
        title: upper ? "超ライブRUSH！" : "ライブRUSH！",
      });
      const opener = page.locator("#encoreStart");
      const bolt = opener.locator(".rush-upgrade-bolt");
      await expect(bolt).toHaveCount(upper ? 1 : 0);
      if (upper) {
        const timing = await opener.evaluate((el) => {
          const read = (part: string) => {
            const animation = el.querySelector(part)?.getAnimations()[0];
            const effect = animation?.effect?.getComputedTiming();
            if (!effect) throw Error("Missing animation for " + part);
            return { delay: Number(effect.delay), end: Number(effect.endTime) };
          };
          return {
            rush: read(".rush-name"),
            bolt: read(".rush-upgrade-bolt"),
            upgrade: read(".rush-upgrade-letter"),
          };
        });
        expect(timing.bolt.delay).toBeGreaterThanOrEqual(timing.rush.end);
        expect(timing.upgrade.delay).toBeGreaterThan(timing.bolt.delay);
      }
      await expect(page.locator(bad)).toHaveCount(0);
      await expect(page.locator(".spinning")).toHaveCount(3);
      await halt(page);
      await expect(page.locator("html")).toHaveAttribute("data-cuts", "1");
      await expect(page.locator(cut)).toHaveCount(0);
      await page.reload();
      await page.keyboard.press("b");
      await lever(page);
      await expect(page.locator("#count")).toHaveText(
        "残り " + (left - 1) + " G",
      );
      await expect(page.locator("html")).not.toHaveAttribute("data-cuts");
    },
  );
}

test("上位前半STの途中に戻るレバーでも開演。見出しはライブRUSH", async ({
  page,
}) => {
  const epoch = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: epoch });
  await page.clock.pauseAt(epoch + 60000);
  const state = {
    ...initial(),
    mode: "bonus",
    bonusType: "bonus",
    phase: "main",
    upper: true,
    left: 1,
    resume: 30,
    games: 80,
    at: 1,
  };
  await addSaveInitScript(
    page,
    (s) => {
      if (!localStorage.getItem("melslot.v3"))
        window.testSave.setItem(
          "melslot.v3",
          JSON.stringify({ s, sound: false, levels: {} }),
        );
    },
    state,
  );
  await page.goto("/");
  await forceNext(page, "bell");
  await page.keyboard.press("b");
  await lever(page);
  await halt(page);
  await page.keyboard.press("b");
  await expect(page.locator("#bonusResult")).toBeVisible();
  const saved = await page.evaluate(
    () => JSON.parse(window.testSave.getItem("melslot.v3") ?? "").s,
  );
  expect(saved).toMatchObject({
    mode: "rush",
    left: 30,
    message: "ライブRUSH！",
  });
  await expect(page.locator("html")).not.toHaveAttribute("data-cuts");
  await forceNext(page, "replay");
  await page.keyboard.press("b");
  const entry = await page.locator("#lowerPanel").evaluate((panel) => {
    if (!(panel instanceof HTMLButtonElement)) throw Error("Lower panel");
    panel.click();
    const card = document.querySelector<HTMLElement>("#encoreStart");
    return { phase: card?.dataset.phase, title: card?.textContent };
  });
  expect(entry).toEqual({ phase: "main", title: "ライブRUSH！" });
  await expect(page.locator(".rush-upgrade-bolt")).toHaveCount(0);
  const title = page.locator("#encoreStart > strong");
  const subtitle = page.locator(".lyric");
  await expect(title).toHaveCSS("flex-direction", "column");
  await expect(title).toHaveCSS("left", "0px");
  await expect(subtitle).toBeHidden();
  await expect(page.locator(".filmTitle:not([hidden])")).toHaveCount(0);
  // The reels wait for the card and ignore stops until it ends.
  await expect(page.locator(".spinning")).toHaveCount(0);
  await halt(page);
  await expect(page.locator(".spinning")).toHaveCount(0);
  await passEntryTitle(page);
  await expect(page.locator("#encoreStart")).toHaveCount(0);
  await expect(subtitle).toBeVisible();
  await halt(page);
  await expect(page.locator("#count")).toHaveText("残り 29 G");
  await expect(page.locator("html")).toHaveAttribute("data-cuts", "1");
});
