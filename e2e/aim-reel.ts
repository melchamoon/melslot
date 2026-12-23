import type { Page } from "@playwright/test";
import { land, period, stopCount } from "../src/engine/reels.ts";
import { savedGame } from "./save.ts";

// Match a real reel angle to the engine's ideal stop, then set that angle
// and press the physical stop in the same browser task.
export async function aimReel(page: Page, reel: number, button?: string) {
  const saved = await savedGame(page);
  if (!saved.spin || saved.spin.stopped.includes(reel)) return;
  const ideal = structuredClone(saved);
  land(ideal, reel);
  const interval = period / stopCount;
  for (let step = 0; step < stopCount; step++) {
    const elapsed = (step + 0.5) * interval;
    const candidate = structuredClone(saved);
    land(candidate, reel, elapsed);
    if (candidate.positions[reel] !== ideal.positions[reel]) continue;
    await stopReelAt(page, reel, elapsed, button);
    return;
  }
  throw new Error("指定したリールの入賞位置に合わせられません");
}

// The reel itself is the button unless another one is named.
export async function stopReelAt(
  page: Page,
  reel: number,
  elapsed: number,
  button?: string,
) {
  await page
    .locator(".reel")
    .nth(reel)
    .evaluate(
      (node, { timing, selector }) => {
        const animation = node.firstElementChild?.getAnimations()[0];
        if (!animation) throw new Error("回転中のリールがありません");
        const target = selector ? document.querySelector(selector) : node;
        if (!(target instanceof HTMLElement))
          throw new Error("停止ボタンがありません");
        animation.currentTime = timing;
        target.click();
      },
      { timing: elapsed, selector: button },
    );
}

// A bell pays only when its first reel is stopped on the seven it asks for.
// Follow the shown order, and aim at that seven.
export async function followOrder(page: Page) {
  const { spin } = await savedGame(page);
  const [first, ...rest] = spin?.nav ?? [0, 1, 2];
  await aimReel(page, first);
  for (const reel of rest) await page.keyboard.press(String(reel + 1));
}
