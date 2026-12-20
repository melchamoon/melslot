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
import { openCamera } from "../camera.ts";
import bonusTracks from "../../src/bonus-tracks.json" with { type: "json" };
import { key } from "../../src/storage.ts";
import { tapAudio } from "./audio.ts";
import { endCardSeconds, makeEndCard } from "./end-card.ts";
import { Cabinet, scenes } from "./scenes.ts";
import { fps, record, viewport } from "./record.ts";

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

async function shoot(origin: string) {
  const browser = await openCamera(false);
  try {
    const clips = [];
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
        await context.addInitScript(
          ({ save, seed }) => {
            localStorage.setItem(save, JSON.stringify(seed));
            Math.random = () => 0.98;
          },
          { save: key, seed: scene.seed() },
        );
        await context.addInitScript(tapAudio);
        const page = await context.newPage();
        const errors: string[] = [];
        page.on("pageerror", (error) => errors.push(error.message));
        page.setDefaultTimeout(10000);
        await page.goto(origin);
        await page.locator("#startupLoading").waitFor({ state: "detached" });
        await page.addStyleTag({
          content:
            "#debugToggle,#debugPanel,#queued,#debugShade{display:none!important}",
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
        await page.locator("#sound").click();
        await page.locator("#sound").evaluate((button) => button.blur());
        await page.waitForFunction(
          () => window.introductionAudio?.context.state === "running",
        );
        await page.waitForTimeout(950);
        await scene.prepare?.(new Cabinet(page));
        take = await record(page, dir, scene.play, scene.start);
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
        "-i",
        join(dir, "frame-%d.jpg"),
        "-i",
        join(dir, "audio.webm"),
        "-filter_complex",
        take.filter,
        "-map",
        "0:v:0",
        "-map",
        "[audio]",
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
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-ar",
        "48000",
        "-ac",
        "2",
        "-shortest",
        join(work, file),
      );
      clips.push("file " + file);
      console.log((take.count / fps).toFixed(2) + " 秒");
    }
    console.log("制作 新台告知");
    await makeEndCard(browser, work, `clip-${scenes.length - 1}.mp4`);
    clips[clips.length - 1] = "file outro.mp4";
    const list = join(work, "clips.txt");
    await writeFile(list, clips.join("\n") + "\n");
    const movie = join(work, "introduction.mp4");
    ffmpeg(
      "-f",
      "concat",
      "-i",
      list,
      "-c",
      "copy",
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
      }[];
    } = JSON.parse(
      execFileSync(
        "ffprobe",
        [
          "-v",
          "error",
          "-show_entries",
          "format=duration:stream=codec_type,codec_name,width,height",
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
    assert(
      info.streams.some(
        (stream) =>
          stream.codec_type === "audio" && stream.codec_name === "aac",
      ),
    );
    ffmpeg("-xerror", "-i", movie, "-f", "null", "-");
    assert(
      duration >= 48 + endCardSeconds && duration <= 58 + endCardSeconds,
      `本編約53秒と告知${endCardSeconds}秒の範囲を外れています (${duration} 秒)`,
    );
    await rename(movie, output);
    console.log(output + " (" + duration.toFixed(2) + " 秒)");
  } finally {
    await browser.close();
  }
}

try {
  await checkRequirements();
  await build({ mode: "debug", build: { outDir: dist }, logLevel: "warn" });
  const server = await preview({
    mode: "debug",
    build: { outDir: dist },
    preview: { host: "127.0.0.1", port: 0 },
    logLevel: "error",
  });
  try {
    const address = server.httpServer.address();
    assert(address && typeof address !== "string");
    await shoot(`http://127.0.0.1:${address.port}/`);
  } finally {
    await server.close();
  }
} finally {
  await rm(work, { recursive: true, force: true });
}
