import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Browser } from "@playwright/test";
import { bonusTracks, readBonusRecording } from "../../src/bonus-track.ts";
import { posterHtml } from "./poster.ts";
import { fps, viewport } from "./record.ts";

export const endCardSeconds = 14;
const musicLeadSeconds = 0.3;
const musicFadeSeconds = 0.3;

async function poster(browser: Browser, path: string) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 2 });
  try {
    await page.setContent(await posterHtml());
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

// Join the last game clip with the poster, with one continuous W BONUS
// recording beginning during the game's blackout.
export async function makeEndCard(
  browser: Browser,
  dir: string,
  lastClip: string,
) {
  const picture = join(dir, "end-card.png");
  const song = join(dir, "end-card.mp3");
  const card = join(dir, "end-card.mp4");
  const output = join(dir, "outro.mp4");
  const last = join(dir, lastClip);
  const lastSeconds = Number(
    execFileSync(
      "ffprobe",
      [
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "csv=p=0",
        last,
      ],
      { encoding: "utf8" },
    ),
  );
  const totalSeconds = lastSeconds + endCardSeconds;
  const songSeconds = musicLeadSeconds + endCardSeconds;
  await poster(browser, picture);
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
    "scale=out_range=full,format=yuvj420p,fade=t=in:st=0:d=0.5",
    "-c:v",
    "libx264",
    "-preset",
    "fast",
    "-crf",
    "18",
    "-pix_fmt",
    "yuvj420p",
    card,
  );
  const list = join(dir, "outro-video.txt");
  await writeFile(list, `file ${lastClip}\nfile end-card.mp4\n`);
  const delay = Math.round((lastSeconds - musicLeadSeconds) * 1000);
  const audio =
    `[1:a]atrim=duration=${lastSeconds},asetpts=PTS-STARTPTS,` +
    `apad=whole_dur=${totalSeconds}[game];` +
    `[2:a]aresample=48000,atrim=duration=${songSeconds},asetpts=PTS-STARTPTS,volume=${gain},` +
    `afade=t=out:st=${songSeconds - musicFadeSeconds}:d=${musicFadeSeconds},` +
    `adelay=${delay}:all=1[song];` +
    `[game][song]amix=inputs=2:duration=first:normalize=0[audio]`;
  ffmpeg(
    "-copyts",
    "-f",
    "concat",
    "-i",
    list,
    "-i",
    last,
    "-i",
    song,
    "-filter_complex",
    audio,
    "-map",
    "0:v:0",
    "-map",
    "[audio]",
    "-c:v",
    "copy",
    "-c:a",
    "aac",
    "-b:a",
    "192k",
    "-ar",
    "48000",
    "-ac",
    "2",
    output,
  );
  return output;
}
