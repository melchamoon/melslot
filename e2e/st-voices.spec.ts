import type { Page } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import { observeChimes, readyChimes } from "./chimes.ts";
import { finishReveal } from "./award-controls.ts";
import { forceNext } from "./debug.ts";
import { expect, test } from "./fixtures.ts";

async function startStage(
  page: Page,
  phase: "intro" | "main" | "st",
  sound = false,
) {
  await page.setViewportSize({ width: 320, height: 568 });
  if (sound) {
    await page.addInitScript(observeChimes);
    await page.addInitScript(() => {
      const sources = AudioBufferSourceNode.prototype;
      sources.start = new Proxy(Reflect.get(sources, "start"), {
        apply(fn, node: AudioBufferSourceNode, args: number[]) {
          if (node.buffer && window.chimes.name(node.buffer) === "dialogue") {
            const root = document.documentElement;
            root.dataset.spoken = String(Number(root.dataset.spoken || 0) + 1);
            const out = node.context.destination;
            window.chimes.muted &&=
              out instanceof GainNode && out.gain.value === 0;
          }
          return Reflect.apply(fn, node, args);
        },
      });
    });
  }
  await page.addInitScript(
    (data) => {
      Math.random = () => 0.98;
      if (!localStorage.getItem("melslot.v2"))
        localStorage.setItem("melslot.v2", JSON.stringify(data));
    },
    {
      s: { ...initial(), mode: "rush", games: 80, at: 1, phase, left: 7 },
      sound,
      levels: {},
    },
  );
  await page.goto("/");
  if (sound) await readyChimes(page);
}

async function lever(page: Page, role: string) {
  await forceNext(page, role);
  await page.click("#lowerPanel");
  await expect(page.locator(".spinning")).toHaveCount(3);
}

const checkSound = async (page: Page, count: number) => {
  await expect
    .poll(() =>
      page.evaluate(() => ({
        starts: Number(document.documentElement.dataset.spoken || 0),
        muted: window.chimes.muted,
      })),
    )
    .toEqual({ starts: count, muted: true });
};

for (const [phase, trigger] of [
  ["intro", "middleCherry"],
  ["main", "strong"],
  ["st", "cherry"],
] as const) {
  test(
    phase + "のSTで静かなリプレイにも会話。V対応役はレバーから赤、最後に金V",
    async ({ page }) => {
      if (phase === "st") {
        const epoch = Date.UTC(2026, 0, 1);
        await page.clock.install({ time: epoch });
        await page.clock.pauseAt(epoch + 60000);
      }
      await startStage(page, phase);
      const line = page.locator(".lyric");
      const v = page.locator("#stStory[data-step=v]");
      await lever(page, "replay");
      await expect(line.locator("img")).toBeVisible();
      await expect(line).toHaveCSS("color", "rgb(20, 36, 63)");
      await expect(line).not.toContainText(
        /ベル|スイカ|チェリー|リプレイ|セッション目|期待度|当選/,
      );
      const opening = await line.innerText();
      const actor = await line.getAttribute("data-actor");
      await page.keyboard.press("1");
      await expect(line).toHaveText(opening);
      await page.keyboard.press("2");
      await expect(line).not.toHaveAttribute("data-actor", actor!);
      const reply = await line.innerText();
      await page.keyboard.press("3");
      await expect(line).toHaveText(reply);
      await expect(v).toHaveCount(0);
      await page.reload();
      await expect(line).toHaveText(reply);
      if (phase === "st") {
        // A quiet encore replay now starts a story even at a 98% roll.
        // Finish the failed challenge before checking the next V trigger.
        await page.keyboard.press("Space");
        await finishReveal(page, "paused");
        await expect(page.locator("#stStory")).toHaveAttribute(
          "data-step",
          "1",
        );
        await expect(page.locator("#stStory[data-v]")).toHaveCount(0);
        for (const key of ["1", "2", "3", "Space", "1", "2", "3", "Space"])
          await page.keyboard.press(key);
        await expect(page.locator("#failure")).toContainText("チャレンジ失敗");
        for (const key of "123") await page.keyboard.press(key);
      }
      await lever(page, "bell");
      await expect(line).toBeEmpty();
      for (const key of "123") await page.keyboard.press(key);
      await lever(page, trigger);
      for (const key of "123") {
        await expect(line.locator("img")).toBeVisible();
        await expect(line).toHaveCSS("color", "rgb(146, 21, 49)");
        await expect(v).toHaveCount(0);
        await expect(page.locator("#skills")).toBeVisible();
        await expect
          .poll(() =>
            line.evaluate((node) => {
              const edge = document
                .querySelector("#skills")!
                .getBoundingClientRect().top;
              return [node, node.querySelector("[data-speaker]")!].every(
                (el) => el.getBoundingClientRect().bottom <= edge,
              );
            }),
          )
          .toBe(true);
        await page.keyboard.press(key);
      }
      await expect(v).toBeVisible();
      await expect(line).toBeEmpty();
    },
  );
}

test("STの会話音は交代時だけ。再表示・ミュート・字幕オフで重ねない", async ({
  page,
}) => {
  await startStage(page, "main", true);
  const line = page.locator(".lyric");
  await lever(page, "replay");
  await checkSound(page, 1);
  await page.keyboard.press("1");
  await page.click("#menu");
  await page.click("#ok");
  await checkSound(page, 1);
  await page.keyboard.press("2");
  await checkSound(page, 2);
  const reply = await line.innerText();
  await page.reload();
  await readyChimes(page);
  await expect(line).toHaveText(reply);
  await page.click("#sound");
  await page.keyboard.press("3");
  await checkSound(page, 0);
  await lever(page, "replay");
  await expect(line.locator("img")).toBeVisible();
  for (const key of "123") await page.keyboard.press(key);
  await checkSound(page, 0);
  await page.click("#sound");
  await page.click("#menu");
  await page.selectOption("#subtitles", "off");
  await page.click("#ok");
  await lever(page, "strong");
  await expect(line).toBeEmpty();
  for (const key of "12") await page.keyboard.press(key);
  await expect(line).toBeEmpty();
  await checkSound(page, 0);
});
