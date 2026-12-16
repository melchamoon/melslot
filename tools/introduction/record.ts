import assert from "node:assert/strict";
import { linkSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { readAudio, startAudio } from "./audio.ts";
import { Cabinet, type Edit } from "./scenes.ts";

export const viewport = { width: 504, height: 896 };
export const fps = 30;
const period = 1000 / fps;
type Range = { start: number; end: number };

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
  play: (cabinet: Cabinet, omit: Edit) => Promise<void>,
) {
  mkdirSync(dir);
  const finish = await camera(page, dir);
  const audioOrigin = await startAudio(page);
  const cuts: Range[] = [];
  const keepFrom = Date.now();
  await play(new Cabinet(page), async (action) => {
    const start = Date.now();
    await action();
    cuts.push({ start, end: Date.now() });
  });
  const finishAt = Date.now();
  const audio = await readAudio(page);
  const frames = await finish();
  assert(frames.length > 1, "No video frames");
  assert(audio.length > 0, "No audio bytes");
  writeFileSync(join(dir, "audio.webm"), audio);

  const ranges: Range[] = [];
  let begin = keepFrom;
  for (const cut of [...cuts, { start: finishAt, end: finishAt }]) {
    ranges.push({ start: begin, end: cut.start });
    begin = cut.end;
  }

  // Chrome sends frames only when the page changes. Retain the last frame
  // for each 30 fps tick, including during the intentional freeze.
  let source = 0;
  let count = 0;
  const audioFilters = ranges.map(({ start, end }, index) => {
    const frameCount = Math.round((end - start) / period);
    assert(frameCount > 1, "Recording cut too short");
    const uniqueFrom = source;
    for (let i = 0; i < frameCount; i++) {
      const at = start + i * period;
      while (source + 1 < frames.length && frames[source + 1].time <= at)
        source++;
      linkSync(frames[source].path, join(dir, "frame-" + count++ + ".jpg"));
    }
    assert(source > uniqueFrom, "Recording stalled");
    const seconds = frameCount / fps;
    const offset = Math.max(0, (start - audioOrigin) / 1000);
    return (
      `[1:a]atrim=start=${offset}:duration=${seconds},asetpts=PTS-STARTPTS,` +
      `apad=whole_dur=${seconds},afade=d=0.025,` +
      `afade=t=out:st=${seconds - 0.04}:d=0.04[a${index}]`
    );
  });
  audioFilters.push(
    ranges.map((_, i) => `[a${i}]`).join("") +
      `concat=n=${ranges.length}:v=0:a=1[audio]`,
  );
  return { count, filter: audioFilters.join(";") };
}
