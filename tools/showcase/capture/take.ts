import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import type { Browser, Page } from "@playwright/test";
import type { Snapshot } from "../../../src/engine/types.ts";
import { prepare, save, viewport } from "./browser.ts";
import { checkpoint } from "./checkpoint.ts";
import { observePortraits } from "./cut-witness.ts";
import { liveJudge } from "./decisions.ts";
import { reserve } from "./reserve.ts";
import { observe, syncCorners, type Guide } from "./observe.ts";
import { showPlan } from "./showplan.ts";
import { spins } from "./spin.ts";
import type { Controls, Evidence } from "./plan.ts";
import type { Segment } from "./segments.ts";

const now = () => Date.now() / 1000;
export class SlowCapture extends Error {}
export interface Take {
  segment: Segment;
  sampleTimes: number[];
  criticalFrom: number;
  criticalUntil: number;
  guides: Guide[];
  draws: Record<string, unknown>[];
  evidence: Evidence[];
}

async function screen(page: Page, state: Take, output: string) {
  const client = await page.context().newCDPSession(page);
  const frames = state.sampleTimes;
  let fault: unknown;
  client.on("Page.screencastFrame", ({ metadata, sessionId, data }) => {
    void client.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
    const time = metadata.timestamp;
    if (!time || fault) return;
    // Keep each distinct 60 Hz flash frame. The rest is edited at 30 fps.
    const gap =
      time >= state.criticalFrom && time <= state.criticalUntil ? 0.007 : 0.019;
    if (frames.length && time - frames.at(-1)! < gap) return;
    try {
      frames.push(time);
      // No unbounded queue if a slow disk cannot keep up with Chrome.
      writeFileSync(
        resolve(output, String(frames.length) + ".jpg"),
        Buffer.from(data, "base64"),
      );
    } catch (e) {
      fault = e;
    }
  });
  await client.send("Page.startScreencast", {
    format: "jpeg",
    quality: 96,
    maxWidth: viewport.width * 2,
    maxHeight: viewport.height * 2,
    everyNthFrame: 1,
  });
  return async () => {
    await client.send("Page.stopScreencast");
    await client.detach();
    if (fault) throw fault;
    return frames;
  };
}

export async function capture(
  browser: Browser,
  origin: string,
  output: string,
  segment: Segment,
) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 2,
    hasTouch: true,
    serviceWorkers: "block",
    reducedMotion: "no-preference",
  });
  const seed = checkpoint(segment).snapshot();
  const { page, errors } = await prepare(context, origin, seed);
  const title = await page.title();
  assert(title.trim());
  const logo = await page.locator(".machine-logo").first().textContent();
  assert.equal(logo?.trim().replace(/\s+/g, " "), title);
  const snapshot = () =>
    page.evaluate((key) => {
      const current: Snapshot = JSON.parse(localStorage.getItem(key)!);
      return current.s;
    }, save);
  const silent = () =>
    page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key)!).sound === false,
      save,
    );
  await page.evaluate(observe);
  await page.evaluate(observePortraits);
  await page.waitForTimeout(450);
  const restored = await snapshot();
  for (const key of [
    "games",
    "coins",
    "left",
    "phase",
    "verdict",
    "cue",
    "mode",
    "bonusType",
  ] as const)
    assert.deepEqual(restored[key], seed.s[key], "saved " + key);
  assert(await silent());
  if (segment === "intro")
    await page
      .locator("main")
      .screenshot({ path: resolve(output, "cabinet.png") });
  await page.bringToFront();
  assert(await page.evaluate(syncCorners), "Recording page is not visible");
  const state: Take = {
    segment,
    draws: [],
    evidence: [],
    guides: [],
    criticalFrom: 0,
    criticalUntil: 0,
    sampleTimes: [],
  };
  const chapters: { name: string; bgm: string | null; time: number }[] = [];
  const wait = (ms: number) => page.waitForTimeout(ms);
  const controller: Omit<Controls, "play"> = {
    page,
    wait,
    snapshot,
    effects: [],
    mark(name, bgm, time = now()) {
      chapters.push({ time, name, bgm });
    },
    setFlag: (flag, rng = 0.84, scene) => reserve(page, save, flag, rng, scene),
    async tap(selector, delay) {
      await page.locator(selector).first().tap();
      const time = await page.evaluate(() => window.shotTap);
      assert(time > 0);
      if (delay) await wait(delay);
      return time;
    },
  };
  const play = spins(controller, state);
  const choose = liveJudge({ ...controller, play }, state);
  const stop = await screen(page, state, output);
  const zero = now();
  await showPlan(segment, {
    play,
    choose,
    wait,
    mark: controller.mark,
    visibleTitle: async (pattern) =>
      assert.match(await page.locator("#stage").innerText(), pattern),
  });
  const until = now();
  const frames = await stop();
  const { draws, evidence, guides } = state;
  const portraits = await page.evaluate(() => window.redShots);
  for (const [part, source] of [
    ["story", "story"],
    ["double", "story"],
    ["park", "park"],
    ["festival", "session"],
    ["intro", "practice"],
    ["late", "practice"],
  ])
    if (segment === part)
      assert.equal(
        portraits.filter((shot) => shot.source === source).length,
        1,
        segment + " red portrait",
      );
  evidence.push(...portraits);
  evidence.sort((a, b) => a.time - b.time);
  assert.equal(await page.evaluate(() => window.shotLog.length), guides.length);
  assert(chapters.every((c, i) => i === 0 || c.time > chapters[i - 1].time));
  assert.deepEqual(errors, []);
  const audioContexts = await page.evaluate(
    () => window.playguideAudioContexts,
  );
  const soundDisabled = await silent();
  assert.equal(audioContexts, 0);
  assert(soundDisabled);
  const witness = await page.evaluate(() => window.cameraWitness);
  assert.equal(witness.hidden, 0);
  // Same lower bound as the 30fps editor. Do not publish a stalled recording.
  if (frames.length <= Math.ceil(30 * (until - zero)) * 0.68)
    throw new SlowCapture("Insufficient frames for a continuous recording.");
  console.log(
    segment,
    (until - zero).toFixed(2) + "s",
    frames.length,
    "frames",
    chapters.length,
    "chapters",
  );
  return {
    zero,
    until,
    soundDisabled,
    audioContexts,
    witness,
    chapters,
    frames,
    guides,
    effects: controller.effects,
    draws,
    evidence,
  };
}
