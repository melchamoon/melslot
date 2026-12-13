import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

function probe(program: string, ...args: string[]) {
  try {
    return execFileSync(program, args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 30_000,
    });
  } catch (cause) {
    throw Error(
      program +
        " を実行できません。インストールとバージョンを確認してください。",
      { cause },
    );
  }
}

function blender() {
  const mac = "/Applications/Blender.app/Contents/MacOS/Blender";
  const requested = process.env.BLENDER;
  let command = requested || "blender";
  let version: string;
  try {
    version = probe(command, "--version");
  } catch (error) {
    if (requested || !existsSync(mac)) throw error;
    command = mac;
    version = probe(command, "--version");
  }
  const match = version.match(/^Blender (\d+)\.(\d+)/m);
  if (!match || +match[1] < 5 || (+match[1] === 5 && +match[2] < 3))
    throw Error(
      "Blender 5.3 以降が必要です。実行ファイルは BLENDER で指定できます。",
    );
  return command;
}

const capabilities = {
  encoders: ["libx264", "aac", "mjpeg"],
  decoders: [
    "h264",
    "mjpeg",
    "png",
    "opus",
    "mp3",
    "aac",
    "pcm_s16le",
    "pcm_f32le",
  ],
  filters: ["aresample", "alimiter"],
};

export function checkCapabilities(
  group: keyof typeof capabilities,
  listing: string,
) {
  const provided = new Set(
    listing.split("\n").map((line) => line.trim().split(/\s+/)[1]),
  );
  const missing = capabilities[group].filter((name) => !provided.has(name));
  if (missing.length)
    throw Error(
      "FFmpeg に必要な機能がありません: " + group + " " + missing.join(", "),
    );
}

export async function preflight(menuOnly: boolean) {
  if (+process.versions.node.split(".")[0] < 24)
    throw Error("Node.js 24 が必要です。");
  const python = probe(
    "python3",
    "-B",
    "-c",
    "import sys; print(int(sys.version_info >= (3, 10)))",
  );
  if (python.trim() !== "1") throw Error("Python 3.10 以降が必要です。");
  probe("ffprobe", "-version");
  if (menuOnly) return undefined;
  if (process.env.VERCEL === "1")
    throw Error(
      "収録にはデバッグ版が必要です。Vercel 以外の環境で実行してください。",
    );
  for (const group of ["encoders", "decoders", "filters"] as const)
    checkCapabilities(group, probe("ffmpeg", "-hide_banner", "-" + group));
  const path = blender();
  try {
    const { openCamera } = await import("./capture/browser.ts");
    const browser = await openCamera();
    await browser.close();
  } catch (cause) {
    throw Error(
      "Chrome を確認できません。CHROME_PATH を指定するか npx playwright install chromium を実行してください。",
      { cause },
    );
  }
  return path.includes("/") ? resolve(path) : path;
}
