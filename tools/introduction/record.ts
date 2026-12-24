import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { CDPSession, Page } from "@playwright/test";
import { readAudio } from "./audio.ts";
import { Cabinet, type SceneStart } from "./scenes.ts";

export const viewport = { width: 504, height: 896 };
export const fps = 30;
export const period = 1000 / fps;

export function framePump(client: CDPSession) {
  const warmup = { active: true };
  const done = (async () => {
    while (warmup.active) {
      await client.send("HeadlessExperimental.beginFrame", {});
      await new Promise((resolve) => setTimeout(resolve, 16));
    }
  })();
  return async () => {
    warmup.active = false;
    await done;
  };
}

export async function record(
  page: Page,
  client: CDPSession,
  dir: string,
  play: (cabinet: Cabinet, time: number) => Promise<void>,
  start?: (cabinet: Cabinet) => Promise<SceneStart>,
  prepare?: (cabinet: Cabinet) => Promise<void>,
) {
  mkdirSync(dir);
  const { virtualTimeTicksBase } = await client.send(
    "Emulation.setVirtualTimePolicy",
    { policy: "pause" },
  );
  const origin = await page.evaluate(() => performance.now());
  await page.evaluate(() => window.introductionAudio!.begin());
  let index = 0;
  let recording = false;
  const now = () => index * period;
  async function step() {
    const frameTimeTicks = virtualTimeTicksBase + now();
    const timing = { frameTimeTicks, interval: period };
    await client.send("HeadlessExperimental.beginFrame", timing);
    const frame = await client.send(
      "HeadlessExperimental.beginFrame",
      recording
        ? { ...timing, screenshot: { format: "jpeg", quality: 92 } }
        : timing,
    );
    if (recording) {
      assert(frame.screenshotData, `Missing frame ${index}`);
      writeFileSync(
        join(dir, `frame-${index}.jpg`),
        Buffer.from(frame.screenshotData, "base64"),
      );
    }
    index++;
    const current = await page.evaluate(() => performance.now());
    const expired = new Promise<void>((resolve) =>
      client.once("Emulation.virtualTimeBudgetExpired", () => resolve()),
    );
    await client.send("Emulation.setVirtualTimePolicy", {
      policy: "advance",
      budget: Math.max(0.1, origin + now() - current),
    });
    await expired;
  }
  const cabinet = new Cabinet(page, now, async (ms) => {
    const frames = Math.ceil(ms / period - 1e-8);
    for (let i = 0; i < frames; i++) await step();
  });
  await cabinet.wait(1000);
  await prepare?.(cabinet);
  recording = true;
  const onset = await start?.(cabinet);
  const first = Math.round((onset?.time ?? now()) / period);
  await play(cabinet, first * period);
  const count = index - first;
  assert(count > 1, "Recording too short");
  const seconds = count / fps;
  const { audio, events } = await readAudio(page, client, first / fps, seconds);
  // Every accepted reel strike must have a corresponding scheduled SE.
  // The SKY BONUS stage answers a stop with strikes of its own.
  const starts = events.filter(
    ({ operation, sound }) =>
      operation === "start" &&
      sound?.kind === "SE" &&
      /^((reelStop|session)$|(judge|cz)Stop|sky-)/.test(sound.name),
  );
  for (const operation of cabinet.operations) {
    if (!/^[123]$/.test(operation.key)) continue;
    assert(
      starts.some(
        (event) =>
          Math.abs(Number(event.values[0]) - operation.frame / fps) <= 1 / fps,
      ),
      `No reel SE at frame ${operation.frame}`,
    );
  }
  writeFileSync(join(dir, "audio.wav"), audio);
  return { first, count, events, operations: cabinet.operations };
}
