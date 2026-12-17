import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Browser } from "@playwright/test";
import { bonusTracks, readBonusRecording } from "../../src/bonus-track.ts";
import { fps, viewport } from "./record.ts";

export const endCardSeconds = 14;
const musicLeadSeconds = 0.3;
const musicFadeSeconds = 0.3;

async function dataUrl(path: string, type: string) {
  return `data:${type};base64,${(await readFile(path)).toString("base64")}`;
}

async function poster(browser: Browser, path: string) {
  const [hero, live, dela, sign] = await Promise.all([
    dataUrl("public/assets/bonus-celebrate.jpg", "image/jpeg"),
    dataUrl("public/assets/rush-band.jpg", "image/jpeg"),
    dataUrl("public/fonts/dela.woff2", "font/woff2"),
    dataUrl("public/fonts/sign.woff2", "font/woff2"),
  ]);
  const page = await browser.newPage({ viewport, deviceScaleFactor: 2 });
  try {
    await page.setContent(`<!doctype html><html lang="ja"><meta charset="utf-8">
      <style>
        @font-face { font-family: Dela; src: url(${dela}); }
        @font-face { font-family: Sign; src: url(${sign}); }
        * { box-sizing: border-box; }
        body { margin: 0; background: #130a20; color: white; }
        main {
          position: relative; width: 504px; height: 896px; overflow: hidden;
          text-align: center; font-family: Dela, "Hiragino Sans", sans-serif;
          background: radial-gradient(ellipse at 50% 25%, #a32359, transparent 52%),
            repeating-conic-gradient(from 0deg at 50% 43%, #ffc26122 0 7deg, transparent 7deg 20deg),
            linear-gradient(150deg, #340b3e, #0b122c 63%, #400921);
        }
        main::after {
          content: ""; position: absolute; inset: 7px; pointer-events: none;
          border: 2px solid #ffe6a2; box-shadow: 0 0 0 3px #8b461f, inset 0 0 0 3px #8b461f;
        }
        .new {
          position: absolute; top: 23px; left: 19px; right: 19px;
          padding: 12px 0 16px; transform: skewY(-3deg);
          background: linear-gradient(100deg, #8e092c, #c0133f 48%, #8e092c);
          border-block: 3px solid #ffda80; box-shadow: 0 8px 18px #000a;
          font-size: 54px; line-height: 1.15; letter-spacing: .09em;
          color: #fff0aa; text-shadow: 0 3px 0 #a65c11, 0 6px 0 #4a1710, 0 8px 12px #000;
        }
        .hero { position: absolute; inset: 126px 12px auto; height: 332px; overflow: hidden; }
        .hero img { width: 100%; height: 100%; object-fit: cover; object-position: 50% 50%; }
        .hero::after {
          content: ""; position: absolute; inset: 0;
          background: linear-gradient(0deg, #190b29 0%, transparent 30%, transparent 94%, #260e38);
        }
        .logo { position: absolute; top: 410px; left: 12px; right: 12px; }
        .logo h1 {
          margin: 0; font-size: 43px; line-height: 1.15; letter-spacing: -.04em;
          transform: skewX(-6deg); color: #fffdf5; paint-order: stroke fill;
          -webkit-text-stroke: 7px #a21c48;
          filter: drop-shadow(0 2px 0 #ffd479) drop-shadow(0 5px 0 #62132f) drop-shadow(0 7px 5px #000);
        }
        .logo p {
          margin: 9px 0 0; font-size: 25px; letter-spacing: -.035em;
          color: #ffdc77; text-shadow: 0 2px #582916, 0 4px 6px #000;
        }
        .live {
          position: absolute; top: 526px; left: 19px; right: 19px; height: 192px;
          border: 2px solid #e8b86a; overflow: hidden; box-shadow: 0 0 12px #f6c16155;
        }
        .live img { width: 100%; height: 100%; object-fit: cover; object-position: center 35%; }
        .live::after { content: ""; position: absolute; inset: 0; background: linear-gradient(transparent 32%, #070a18dd); }
        .live strong {
          position: absolute; z-index: 1; bottom: 10px; left: 0; right: 0;
          font-size: 36px; font-weight: normal; color: #ffecaa;
          text-shadow: 0 2px #a35b11, 0 4px #52132b, 0 6px 8px #000;
        }
        .features {
          position: absolute; top: 738px; left: 19px; right: 19px;
          display: flex; flex-direction: column; gap: 6px;
        }
        .features div { display: flex; gap: 6px; }
        .features b {
          flex: 1; padding: 8px 2px; border: 1px solid #f8dc96;
          font: 28px/1.2 Sign, Dela, sans-serif; text-shadow: 0 2px 3px #000;
          background: linear-gradient(135deg, #801c2e, #391332);
        }
        .features b:nth-child(2) { background: linear-gradient(135deg, #186992, #251c58); }
        .features > b {
          font-size: 36px; color: #fff5c5;
          background: linear-gradient(110deg, #991747, #204d8e 55%, #601654);
        }
      </style>
      <main aria-label="スロットめるちゃも 新台登場">
        <div class="new">新台登場</div>
        <div class="hero"><img src="${hero}" alt="めるちゃもとナギ"></div>
        <div class="logo"><h1>スロットめるちゃも</h1><p>～ここから、セッション！～</p></div>
        <div class="live"><img src="${live}" alt="二人のライブ"><strong>ライブRUSH</strong></div>
        <div class="features"><div><b>W BONUS</b><b>SKY BONUS</b></div><b>DUAL DRIVE</b></div>
      </main></html>`);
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
