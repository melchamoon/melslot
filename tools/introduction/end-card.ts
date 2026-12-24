import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Browser } from "@playwright/test";
import { bonusTracks, readBonusRecording } from "../../src/bonus-track.ts";
import { saveScript } from "../../e2e/save-script.ts";
import { sealRecord } from "../../src/save-codec.ts";
import { key } from "../../src/storage.ts";
import { shootCabinet } from "../cabinet-view.ts";
import { posterHtml } from "./poster.ts";
import { sampleRate } from "./audio.ts";
import { fps, viewport } from "./record.ts";
import { cabinetSeed } from "./scenes.ts";

export const endCardSeconds = 14;
const musicLeadSeconds = 0.3;
const musicFadeSeconds = 0.3;

// The game itself draws the machine, so the poster follows every change of it.
async function machine(browser: Browser, origin: string) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 2,
    reducedMotion: "reduce",
    serviceWorkers: "block",
  });
  try {
    await context.addInitScript({ content: await saveScript() });
    await context.addInitScript(
      ([save, seed]) => localStorage.setItem(save, seed),
      [key, sealRecord(JSON.stringify(cabinetSeed()), "save", true)] as const,
    );
    const page = await context.newPage();
    await page.goto(origin);
    await page.locator("#startupLoading").waitFor({ state: "detached" });
    await page.locator('#judgeView[data-step="seven"]').waitFor();
    return await shootCabinet(page);
  } finally {
    await context.close();
  }
}

export async function poster(browser: Browser, origin: string, path: string) {
  const cabinet = await machine(browser, origin);
  const page = await browser.newPage({ viewport, deviceScaleFactor: 2 });
  try {
    await page.setContent(await posterHtml(cabinet));
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((image) => image.decode()));
    });
    await page.screenshot({ path });
  } finally {
    await page.close();
  }
}

function ffmpeg(...args: string[]) {
  execFileSync(
    "ffmpeg",
    ["-hide_banner", "-loglevel", "error", "-nostdin", ...args],
    {
      stdio: "inherit",
    },
  );
}

// Encode the poster using the same time base as the game clips.
export async function makeEndCard(
  browser: Browser,
  origin: string,
  dir: string,
) {
  const picture = join(dir, "end-card.png");
  const song = join(dir, "end-card.mp3");
  const card = join(dir, "end-card.mp4");
  await poster(browser, origin, picture);
  const { archive, gain } = bonusTracks.originalBonus;
  const packed = await readFile(join("assets", archive));
  const track = await readBonusRecording(Uint8Array.from(packed).buffer);
  await writeFile(song, Buffer.from(track));
  ffmpeg(
    "-loop",
    "1",
    "-framerate",
    String(fps),
    "-i",
    picture,
    "-t",
    String(endCardSeconds),
    "-vf",
    "format=yuv420p,fade=t=in:st=0:d=0.5",
    "-c:v",
    "libx264",
    "-preset",
    "fast",
    "-crf",
    "18",
    "-pix_fmt",
    "yuv420p",
    "-video_track_timescale",
    "30000",
    card,
  );
  return { song, gain };
}

// Join PCM first and encode AAC once, so codec delay cannot accumulate
// between clips. The W BONUS track begins during the last blackout.
export function mixAudio(clipSeconds: number[], gain: number) {
  const gameSeconds = clipSeconds.reduce((sum, seconds) => sum + seconds, 0);
  const totalSeconds = gameSeconds + endCardSeconds;
  const songSeconds = musicLeadSeconds + endCardSeconds;
  const delaySamples = Math.round(
    (gameSeconds - musicLeadSeconds) * sampleRate,
  );
  const filters = clipSeconds.map(
    (seconds, index) =>
      `[${index + 1}:a]afade=d=0.025,afade=t=out:st=${seconds - 0.04}:d=0.04[a${index}]`,
  );
  const inputs = clipSeconds.map((_, index) => `[a${index}]`).join("");
  filters.push(
    `${inputs}concat=n=${clipSeconds.length}:v=0:a=1,apad=whole_dur=${totalSeconds}[game]`,
    `[${clipSeconds.length + 1}:a]aresample=${sampleRate},atrim=duration=${songSeconds},asetpts=PTS-STARTPTS,volume=${gain},` +
      `afade=t=out:st=${songSeconds - musicFadeSeconds}:d=${musicFadeSeconds},adelay=${delaySamples}S:all=1[song]`,
    "[game][song]amix=inputs=2:duration=first:normalize=0[audio]",
  );
  return filters.join(";");
}
