import type { Page } from "@playwright/test";
import { land, period, stopCount } from "../src/engine/reels.ts";
import type { GameState } from "../src/engine/types.ts";

// Match a real reel angle to the engine's ideal stop, then set that angle
// and press the physical stop in the same browser task.
export async function aimReel(page: Page, reel: number) {
  const saved = await page.evaluate(
    (): GameState => JSON.parse(window.testSave.getItem("melslot.v3")!).s,
  );
  if (!saved.spin || saved.spin.stopped.includes(reel)) return;
  const ideal = structuredClone(saved);
  land(ideal, reel);
  const interval = period / stopCount;
  for (let step = 0; step < stopCount; step++) {
    const elapsed = (step + 0.5) * interval;
    const candidate = structuredClone(saved);
    land(candidate, reel, elapsed);
    if (candidate.positions[reel] !== ideal.positions[reel]) continue;
    await stopReelAt(page, reel, elapsed);
    return;
  }
  throw new Error("指定したリールの入賞位置に合わせられません");
}

export async function stopReelAt(page: Page, reel: number, elapsed: number) {
  await page
    .locator(".reel")
    .nth(reel)
    .evaluate((node, timing) => {
      const animation = node.firstElementChild?.getAnimations()[0];
      if (!animation) throw new Error("回転中のリールがありません");
      animation.currentTime = timing;
      if (!(node instanceof HTMLElement))
        throw new Error("リール要素がありません");
      node.click();
    }, elapsed);
}
