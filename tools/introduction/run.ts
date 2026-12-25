import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  access,
  mkdtemp,
  mkdir,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { join, resolve } from "node:path";
import { build, preview } from "vite";
import { openFrameBrowser, framePage } from "./browser.ts";
import bonusTracks from "../../src/bonus-tracks.json" with { type: "json" };
import { sealRecord } from "../../src/save-codec.ts";
import { saveScript } from "../../e2e/save-script.ts";
import { key } from "../../src/storage.ts";
import { waitKey } from "../../src/debug/wait.ts";
import { audioOptions, installAudio, sampleRate } from "./audio.ts";
import { staleCabinet } from "../cabinet-view.ts";
import { endCardSeconds, makeEndCard, mixAudio } from "./end-card.ts";
import { scenes } from "./scenes.ts";
import { fps, framePump, record, viewport } from "./record.ts";

const output = resolve("standalone/introduction.mp4");
await mkdir("standalone", { recursive: true });
const work = await mkdtemp(resolve("standalone/.introduction-"));
const dist = join(work, "build");

function ffmpeg(...args: string[]) {
  execFileSync(
    "ffmpeg",
    ["-hide_banner", "-loglevel", "error", "-nostdin", ...args],
    {
      stdio: "inherit",
    },
  );
}

async function checkRequirements() {
  for (const tool of ["ffmpeg", "ffprobe"]) {
    try {
      execFileSync(tool, ["-version"]);
    } catch {
      throw Error(
        tool + " が必要です。docs/standalone.md を参照してください。",
      );
    }
  }
  for (const path of [
    "assets/basic.sfx",
    "assets/cabinet.sfx",
    "assets/stage.score",
    ...Object.values(bonusTracks).map(({ archive }) => "assets/" + archive),
  ]) {
    try {
      await access(path);
    } catch {
      throw Error(
        path +
          " がありません。docs/testing.md の手順で非公開音源を復元してください。",
      );
    }
  }
}

// Draw the cabinet and its lamps again if the model has changed since.
function renderCabinet() {
  if (!staleCabinet().length) return;
  console.log("筐体のモデルが変わったため、筐体の画像を描き直します");
  try {
    execFileSync("python3", ["tools/cabinet/render.py"], { stdio: "inherit" });
  } catch {
    throw Error(
      "筐体の画像を描き直せませんでした。docs/cabinet.md を参照してください。",
    );
  }
}

async function shoot(origin: string) {
  const { browser, close } = await openFrameBrowser();
  try {
    const clips: string[] = [];
    const clipSeconds: number[] = [];
    const audioInputs: string[] = [];
    const timeline = [];
    for (const [index, scene] of scenes.entries()) {
      console.log(`収録 ${index + 1}/${scenes.length} ${scene.name}`);
      const context = await browser.newContext({
        viewport,
        deviceScaleFactor: 2,
        reducedMotion: "no-preference",
        serviceWorkers: "block",
      });
      const dir = join(work, String(index));
      let take;
      try {
        await context.addInitScript({ content: await saveScript() });
        await context.addInitScript(
          ({ save, seed, wait }) => {
            localStorage.setItem(save, seed);
            // Every scene has its own timing.
            localStorage.setItem(wait, "0");
            Math.random = () => 0.98;
          },
          {
            save: key,
            seed: sealRecord(JSON.stringify(scene.seed()), "save", true),
            wait: waitKey,
          },
        );
        await context.addInitScript(installAudio, audioOptions);
        const { page, client } = await framePage(context);
        const stopPump = framePump(client);
        const errors: string[] = [];
        try {
          page.on("pageerror", (error) => errors.push(error.message));
          page.setDefaultTimeout(10000);
          await page.goto(origin);
          await page.locator("#startupLoading").waitFor({ state: "detached" });
          await page.addStyleTag({
            content:
              "#debugToggle,#debugPanel,#queued,#debugShade,#lowerPanel::after{display:none!important}",
          });
          await page.evaluate(() => document.fonts.ready);
          await page.waitForFunction(() => {
            const reels = [
              ...document.querySelectorAll<HTMLImageElement>(".reel img"),
            ];
            return (
              reels.length > 0 &&
              reels.every((img) => img.complete && img.naturalWidth)
            );
          });
          // Unlock with deterministic noise, then restore the fixed draw.
          await page.locator("#sound").evaluate((button: HTMLElement) => {
            const draw = Math.random;
            let random = 1;
            Math.random = () => {
              random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
              return random / 4294967296;
            };
            try {
              button.click();
            } finally {
              Math.random = draw;
            }
          });
          await page.locator("#sound").evaluate((button) => button.blur());
          await page.waitForFunction(() => !!window.introductionAudio);
          await page.waitForTimeout(950);
        } finally {
          await stopPump();
        }
        take = await record(
          page,
          client,
          dir,
          scene.play,
          scene.start,
          scene.prepare,
        );
        assert.deepEqual(errors, [], scene.name);
      } finally {
        await context.close();
      }
      const file = `clip-${index}.mp4`;
      const fadeFrames = Math.round(fps * 0.15);
      const fadeOutAt = take.count - 1 - fadeFrames;
      const videoFilters = [
        ...(index > 0 ? [`fade=t=in:s=0:n=${fadeFrames}`] : []),
        `fade=t=out:s=${fadeOutAt}:n=${fadeFrames}`,
      ];
      ffmpeg(
        "-framerate",
        String(fps),
        "-start_number",
        String(take.first),
        "-i",
        join(dir, "frame-%d.jpg"),
        "-map",
        "0:v:0",
        "-vf",
        videoFilters.join(","),
        "-frames:v",
        String(take.count),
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
        join(work, file),
      );
      clips.push("file " + file, "duration " + (take.count / fps).toFixed(9));
      clipSeconds.push(take.count / fps);
      audioInputs.push("-i", join(dir, "audio.wav"));
      timeline.push({
        name: scene.name,
        first: take.first,
        count: take.count,
        events: take.events,
        operations: take.operations,
      });
      console.log((take.count / fps).toFixed(2) + " 秒");
    }
    console.log("制作 新台告知");
    const { song, gain } = await makeEndCard(browser, origin, work);
    clips.push("file end-card.mp4", "duration " + endCardSeconds);
    const list = join(work, "clips.txt");
    await writeFile(list, clips.join("\n") + "\n");
    const movie = join(work, "introduction.mp4");
    ffmpeg(
      "-f",
      "concat",
      "-i",
      list,
      ...audioInputs,
      "-i",
      song,
      "-filter_complex",
      mixAudio(clipSeconds, gain),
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
      "-movflags",
      "+faststart",
      movie,
    );
    const info: {
      format: { duration: string };
      streams: {
        codec_type: string;
        codec_name: string;
        width?: number;
        height?: number;
        duration?: string;
        nb_frames?: string;
        r_frame_rate?: string;
        start_time?: string;
      }[];
    } = JSON.parse(
      execFileSync(
        "ffprobe",
        [
          "-v",
          "error",
          "-show_entries",
          "format=duration:stream=codec_type,codec_name,width,height,duration,nb_frames,r_frame_rate,start_time",
          "-of",
          "json",
          movie,
        ],
        { encoding: "utf8" },
      ),
    );
    const duration = Number(info.format.duration);
    const video = info.streams.find((stream) => stream.codec_type === "video");
    assert.equal(video?.codec_name, "h264");
    assert.equal(video.width, viewport.width * 2);
    assert.equal(video.height, viewport.height * 2);
    const sound = info.streams.find((stream) => stream.codec_type === "audio");
    assert.equal(sound?.codec_name, "aac");
    const frameCount =
      timeline.reduce((sum, take) => sum + take.count, 0) +
      endCardSeconds * fps;
    assert.equal(Number(video.nb_frames), frameCount);
    assert.equal(video.r_frame_rate, "30/1");
    assert(Math.abs(Number(video.duration) - frameCount / fps) < 0.001);
    assert(Math.abs(Number(sound.duration) - frameCount / fps) < 1 / fps);
    assert.equal(Number(video.start_time), 0);
    assert.equal(Number(sound.start_time), 0);
    ffmpeg("-xerror", "-i", movie, "-f", "null", "-");
    assert(
      duration >= 50 + endCardSeconds && duration <= 60 + endCardSeconds,
      `本編約55秒と告知${endCardSeconds}秒の範囲を外れています (${duration} 秒)`,
    );
    await rename(movie, output);
    await writeFile(
      resolve("standalone/introduction-audio.json"),
      JSON.stringify(
        { fps, sampleRate, scenes: timeline, endCardSeconds },
        null,
        2,
      ),
    );
    console.log(output + " (" + duration.toFixed(2) + " 秒)");
  } finally {
    await close();
  }
}

try {
  await checkRequirements();
  renderCabinet();
  await build({ mode: "debug", build: { outDir: dist }, logLevel: "warn" });
  const server = await preview({
    mode: "debug",
    build: { outDir: dist },
    preview: {
      host: "127.0.0.1",
      port: 0,
      allowedHosts: ["host.docker.internal"],
    },
    logLevel: "error",
  });
  try {
    const address = server.httpServer.address();
    assert(address && typeof address !== "string");
    const host =
      process.platform === "linux" ? "127.0.0.1" : "host.docker.internal";
    await shoot(`http://${host}:${address.port}/`);
  } finally {
    await server.close();
  }
} finally {
  await rm(work, { recursive: true, force: true });
}
