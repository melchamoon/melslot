import assert from "node:assert/strict";
import { linkSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { readAudio, startAudio } from "./audio.ts";
import { Cabinet, type SceneStart } from "./scenes.ts";

export const viewport = { width: 504, height: 896 };
// The double-seven guide flashes 45 times in 1.65 seconds. A 30 fps
// sampling grid aliases that ~27 Hz pulse into a slow ~3 Hz flicker.
export const fps = 60;
const period = 1000 / fps;

async function camera(page: Page, dir: string) {
  const client = await page.context().newCDPSession(page);
  const frames: { time: number; path: string }[] = [];
  let fault: unknown;
  client.on("Page.screencastFrame", ({ metadata, sessionId, data }) => {
    void client.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
    if (!metadata.timestamp || fault) return;
    const time = metadata.timestamp * 1000;
    if (time <= (frames.at(-1)?.time ?? 0)) return;
    const path = join(dir, "source-" + frames.length + ".jpg");
    try {
      writeFileSync(path, Buffer.from(data, "base64"));
      frames.push({ time, path });
    } catch (error) {
      fault = error;
    }
  });
  await client.send("Page.startScreencast", {
    format: "jpeg",
    quality: 92,
    maxWidth: viewport.width * 2,
    maxHeight: viewport.height * 2,
  });
  return async () => {
    await client.send("Page.stopScreencast");
    await client.detach();
    if (fault) throw fault;
    return frames;
  };
}

export async function record(
  page: Page,
  dir: string,
  play: (cabinet: Cabinet, time: number) => Promise<void>,
  start?: (cabinet: Cabinet) => Promise<SceneStart>,
) {
  mkdirSync(dir);
  const finish = await camera(page, dir);
  const audioOrigin = await startAudio(page);
  const cabinet = new Cabinet(page);
  const onset = await start?.(cabinet);
  const keepFrom = onset?.time ?? Date.now();
  await play(cabinet, keepFrom);
  const finishAt = Date.now();
  const audio = await readAudio(page);
  const frames = await finish();
  assert(frames.length > 1, "No video frames");
  assert(audio.length > 0, "No audio bytes");
  writeFileSync(join(dir, "audio.webm"), audio);

  // Chrome sends frames only when the page changes. Retain the last frame
  // for each output tick, including during the intentional freeze.
  // Keep the lever sound and use the first painted scene frame from its onset.
  let source = onset
    ? frames.findIndex((frame) => frame.time >= onset.frameFrom)
    : 0;
  assert(source >= 0, "No frame after scene start");
  const count = Math.round((finishAt - keepFrom) / period);
  assert(count > 1, "Recording too short");
  for (let i = 0; i < count; i++) {
    const at = keepFrom + i * period;
    while (source + 1 < frames.length && frames[source + 1].time <= at)
      source++;
    linkSync(frames[source].path, join(dir, "frame-" + i + ".jpg"));
  }
  assert(source > 0, "Recording stalled");
  const seconds = count / fps;
  const offset = Math.max(0, (keepFrom - audioOrigin) / 1000);
  const filter =
    `[1:a]atrim=start=${offset}:duration=${seconds},asetpts=PTS-STARTPTS,` +
    `apad=whole_dur=${seconds},afade=d=0.025,` +
    `afade=t=out:st=${seconds - 0.04}:d=0.04[audio]`;
  return { count, filter };
}
