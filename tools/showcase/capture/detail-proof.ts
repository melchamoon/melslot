import assert from "node:assert/strict";

import type { Page } from "@playwright/test";
import type { Evidence, Finale, Options } from "./plan.ts";
import type { GameState } from "../../../src/engine/types.ts";

export async function proof(
  page: Page,
  spec: Options["proof"],
  steps: number,
  log: Evidence[],
) {
  if (!spec?.[steps]) return;
  const [kind, beat] = spec[steps].split(":");
  const selector =
    kind === "lock"
      ? '#lock[data-shot="' +
        beat +
        '"] .session-camera[data-step="' +
        (steps + 1) +
        '"]'
      : '#cueShot[data-kind="' + kind + '"][data-beat="' + beat + '"] img';
  const el = page.locator(selector);
  await el.waitFor({ state: "visible", timeout: 1800 });
  const report = await el.evaluate((node: HTMLImageElement) => {
    const lcd = node.closest(".lcd")!;
    const bounds = lcd.getBoundingClientRect();
    const shot = node.getBoundingClientRect();
    const title = lcd.querySelector(".lyric")?.textContent;
    return {
      time: (performance.timeOrigin + performance.now()) / 1000,
      text: title,
      size: [shot.width, shot.height],
      natural: node.naturalWidth,
      fit: shot.bottom >= bounds.top && shot.top <= bounds.bottom,
      stage: node.closest<HTMLElement>("#lock")?.dataset.stage,
      open: !!document.querySelector("dialog[open],main[inert]"),
    };
  });
  assert(report.fit && !report.open);
  if (kind !== "lock") assert(report.natural > 800 && report.text);
  else assert.equal(Number(report.stage), steps + 1);
  log.push({ kind, beat, steps, ...report });
}

export async function vow(
  page: Page,
  s: GameState,
  time: number,
  log: Evidence[],
) {
  assert(s.hold?.guaranteed);
  const card = page.locator("#stStory[data-step=v] .st-v");
  await card
    .locator(".st-v-metal")
    .waitFor({ state: "visible", timeout: 2100 });
  assert((await card.textContent())?.includes("V"));
  // Cold loads can use a generic duet as a fallback. Only accept the final
  // standalone art with the embossed metal above it for the filmed version.
  const img = card.locator(".st-v-stage > img");
  await img.waitFor({ state: "visible", timeout: 500 });
  const photo = await img.evaluate((el: HTMLImageElement) => ({
    source: new URL(el.src).pathname.split("/").at(-1),
    width: el.naturalWidth,
  }));
  assert.equal(photo.source, "st-victory.jpg");
  assert(photo.width > 800);
  log.push({ time, kind: "vow", story: s.hold.story, ...photo });
}

export async function closingBeat(
  page: Page,
  stage: Finale,
  step: number,
  log: Evidence[],
) {
  const beat = ["lift", "pick", "strike"][step];
  const light = await page.locator("#stEnding").evaluate(
    (el: HTMLElement) => ({
      beat: el.dataset.beat,
      stage: el.dataset.stage,
      stroke: el.dataset.stroke,
      time: (performance.timeOrigin + performance.now()) / 1000,
    }),
    null,
    { timeout: 1200 },
  );
  assert.equal(light.beat, beat);
  assert.equal(light.stage, stage);
  if (stage === "last" && step !== 0)
    assert.equal(light.stroke, step === 1 ? "up" : "down");
  log.push({ kind: "last-beat", ...light });
}

export async function liveResult(
  page: Page,
  s: GameState,
  time: number,
  log: Evidence[],
) {
  const run = s.lives[0];
  const tier = run.upper ? 2 : run.chain ? 1 : 0;
  const asset = ["live-home", "live-snapshot", "live-sunrise"][tier];
  const image = page.locator(
    '#recap[data-tier="' +
      tier +
      '"] #tourStill img[data-ready]:not([data-fallback])[data-shot="' +
      asset +
      '"]',
  );
  await image.waitFor({ state: "visible", timeout: 2300 });
  const result = await image.evaluate((node: HTMLImageElement) => ({
    title: document.querySelector("#tourName")?.textContent?.trim(),
    paid: document
      .querySelector("#tourValue")
      ?.textContent?.replace(/[^0-9]/g, ""),
    valid: node.naturalWidth > 0,
  }));
  assert.equal(result.title, "LIVE RESULT");
  assert(result.valid);
  assert.equal(Number(result.paid), s.lives[0].paid);
  log.push({ time, kind: "live-result", asset, ...result });
}

// A still image and a paused <video> look the same on its first frame.
// Validate two decoded instants on the same moving, looping stage instead.
export async function duoPosition(page: Page) {
  const clip = page.locator('video.stageFilm.ready[data-angle="duo"]');
  await clip.waitFor({ state: "visible" });
  const sample = await clip.evaluate((v: HTMLVideoElement) => ({
    src: new URL(v.currentSrc).pathname.split("/").at(-1),
    running: v.loop && !v.paused && v.muted && v.readyState >= 2,
    seconds: v.currentTime,
    frames: v.getVideoPlaybackQuality().totalVideoFrames,
    time: (performance.timeOrigin + performance.now()) / 1000,
  }));
  assert.equal(sample.src, "stage-duo.mp4");
  assert(sample.running, "DUAL BONUS video stalled");
  return sample;
}
