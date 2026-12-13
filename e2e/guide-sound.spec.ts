import { bonusLanding, bonusUnlock, plateEnd } from "./reveal-times.ts";
import type { Page } from "@playwright/test";
import { forceDetails, openDebug } from "./debug.ts";
import { test, expect } from "./fixtures.ts";

declare global {
  interface Window {
    guideVoices: () => { active: number; started: number; muted: boolean };
  }
}

// Observe only sustained voices, not the short reel, bell and video sounds.
// The existing fixture still mutes the final GainNode in every audio context.
function observeGuide() {
  const scheduled = new WeakMap<OscillatorNode, number>();
  const active = new Set<OscillatorNode>();
  let started = 0;
  let muted = true;
  const nodes = OscillatorNode.prototype;
  nodes.start = new Proxy(Reflect.get(nodes, "start"), {
    apply(start, node: OscillatorNode, args: [number?]) {
      scheduled.set(node, args[0] ?? node.context.currentTime);
      return Reflect.apply(start, node, args);
    },
  });
  nodes.stop = new Proxy(Reflect.get(nodes, "stop"), {
    apply(stop, node: OscillatorNode, args: [number?]) {
      const now = node.context.currentTime;
      const duration = (args[0] ?? 0) - (scheduled.get(node) ?? now);
      if (Math.abs(duration - 3) < 0.01 && !active.has(node)) {
        started++;
        active.add(node);
        const output = node.context.destination;
        muted &&= output instanceof GainNode && output.gain.value === 0;
        node.addEventListener("ended", () => active.delete(node));
      } else if (!args[0] || args[0] <= now) active.delete(node);
      return Reflect.apply(stop, node, args);
    },
  });
  window.guideVoices = () => ({ active: active.size, started, muted });
}

const read = (page: Page) => page.evaluate(() => window.guideVoices());
const plate = ".lcd > .light-guide";
async function preview(page: Page) {
  await openDebug(page, "films");
  await page.click("#previewGuide");
}
test.beforeEach(async ({ page }) => {
  await page.addInitScript(observeGuide);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
});

test("初回プレビューで3秒の音を1回だけ開始。再選択・停止・自然終了で残さない", async ({
  page,
}) => {
  await preview(page);
  await expect(page.locator(plate)).toHaveCount(1);
  const first = await read(page);
  expect(first.muted).toBe(true);
  expect(first.active).toBeGreaterThan(2);
  expect(first.started).toBe(first.active);
  await preview(page);
  await expect(page.locator(plate)).toHaveCount(1);
  expect(await read(page)).toEqual({ ...first, started: first.started * 2 });
  await openDebug(page, "films");
  await page.click("#endPreview");
  await expect(page.locator(plate)).toHaveCount(0);
  expect((await read(page)).active).toBe(0);
  await preview(page);
  await expect(page.locator(plate)).toHaveCount(1);
  await expect(page.locator(plate)).toHaveCount(0);
  await expect(page.locator("#endPreview")).toBeDisabled();
  expect(await read(page)).toEqual({
    ...first,
    active: 0,
    started: first.started * 3,
  });
});

test("ミュート後の再開・SE音量ゼロ・動き抑制・リロードで導光板の音を残さない", async ({
  page,
}) => {
  await preview(page);
  const first = await read(page);
  expect(first.active).toBeGreaterThan(2);
  await page.click("#sound");
  expect((await read(page)).active).toBe(0);
  await preview(page);
  await expect(page.locator(plate)).toHaveCount(1);
  await page.click("#sound");
  expect(await read(page)).toEqual({ ...first, active: 0 });
  await page.click("#menu");
  await expect(page.locator(plate)).toHaveCount(0);
  await page.fill("#fx", "0");
  await page.click("#ok");
  await preview(page);
  await expect(page.locator(plate)).toHaveCount(1);
  expect(await read(page)).toEqual({ ...first, active: 0 });
  await page.click("#menu");
  await page.fill("#fx", "65");
  await page.click("#ok");
  await preview(page);
  expect((await read(page)).active).toBe(first.active);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator(plate)).toHaveCount(0);
  await preview(page);
  expect(await read(page)).toEqual({
    ...first,
    active: 0,
    started: first.started * 2,
  });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await preview(page);
  await page.reload();
  await expect(page.locator(plate)).toHaveCount(0);
  expect(await read(page)).toEqual({ active: 0, started: 0, muted: true });
});

test("セッション最終ゲームの虹色導光板は専用音と合成音を重ねず、再入力でも合成音を始めない", async ({
  page,
}) => {
  const epoch = Date.UTC(2026, 1, 1);
  await page.clock.install({ time: epoch });
  await page.clock.pauseAt(epoch + 60000);
  await page.reload();
  await forceDetails(page, "high", {
    game: "8",
    role: "bell",
    result: "now",
    lock: "3",
  });
  await page.click("#lowerPanel");
  await page.keyboard.press("1");
  await page.keyboard.press("2");
  expect((await read(page)).started).toBe(0);
  await page.keyboard.press("3");
  await expect(page.locator(plate)).toHaveCount(0);
  expect((await read(page)).started).toBe(0);
  await page.click("#lowerPanel");
  await expect(page.locator(plate)).toHaveAttribute("data-tone", "rainbow");
  const silent = { active: 0, started: 0, muted: true };
  expect(await read(page)).toEqual(silent);
  await page.keyboard.press("Space");
  await expect(page.locator(plate)).toHaveCount(1);
  await page.clock.runFor(bonusLanding);
  await expect(page.locator(".frame")).toHaveAttribute(
    "data-reveal",
    "session",
  );
  expect(await read(page)).toEqual(silent);
  await page.clock.runFor(plateEnd - bonusLanding - 1);
  await expect(page.locator(plate)).toHaveCount(1);
  await page.clock.runFor(1);
  await expect(page.locator(plate)).toHaveCount(0);
  await page.clock.runFor(bonusUnlock - plateEnd - 1);
  await expect(page.locator("#awardArt[data-confirmed]")).toBeHidden();
  await page.clock.runFor(1);
  await expect(page.locator("#awardArt[data-confirmed]")).toBeVisible();
  expect(await read(page)).toEqual(silent);
});
