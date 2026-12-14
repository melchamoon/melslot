import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { preview } from "vite";
import { openCamera } from "./browser.ts";
import { segments } from "./segments.ts";
import { capture, SlowCapture } from "./take.ts";
import { errors } from "@playwright/test";

const root = resolve(import.meta.dirname, "../../..");
const output = "dist-local";
const dist = join(root, output);

// Hash the live inputs, never a machine-specific path or a fixed release.
function signature(dir: string) {
  const hash = createHash("sha256");
  const files = readdirSync(dir, { recursive: true, encoding: "utf8" }).sort();
  for (const file of files) {
    const full = join(dir, file);
    if (file.endsWith(".DS_Store") || !statSync(full).isFile()) continue;
    hash
      .update(file.replaceAll("\\", "/"))
      .update("\0")
      .update(readFileSync(full));
  }
  return hash.digest("hex");
}

export function capturePreview(project = root) {
  return preview({
    root: project,
    configFile: false,
    envDir: false,
    logLevel: "error",
    build: { outDir: output },
    // Port 0 gives up after three probes. A nonzero start lets Vite
    // advance past busy ports, including a race at the actual bind.
    preview: { port: 5374, strictPort: false, host: "127.0.0.1", open: false },
  });
}

async function record(dir: string, segment: string) {
  const recording = signature(dist);
  const source = signature(join(root, "src"));
  const server = await capturePreview();
  try {
    const url = server.resolvedUrls?.local[0];
    assert(url, "No local preview address");
    const browser = await openCamera();
    try {
      const shot = await capture(browser, url, dir, segment);
      assert.equal(
        signature(dist),
        recording,
        "dist-local changed during capture",
      );
      assert.equal(
        signature(join(root, "src")),
        source,
        "Game sources changed during capture",
      );
      writeFileSync(
        join(dir, "capture.json"),
        JSON.stringify({ ...shot, recording, source }),
      );
    } finally {
      await browser.close();
    }
  } finally {
    await server.close();
  }
}

async function main() {
  const [work, segment, ...extra] = process.argv.slice(2);
  if (!work || !segments.includes(segment) || extra.length) {
    throw new Error(
      "Usage: node tools/showcase/capture/run.ts <work> <segment>\n" +
        segments.join(", "),
    );
  }
  if (!existsSync(join(dist, "index.html")))
    throw new Error("Run npm run build:local before capture.");
  mkdirSync(work, { recursive: true });
  const target = resolve(work, "hd-" + segment);
  const earlier = lstatSync(target, { throwIfNoEntry: false });
  if (earlier) {
    assert(earlier.isDirectory(), "Expected capture folder: " + target);
    const entries = readdirSync(target, { withFileTypes: true });
    assert(
      (!entries.length || entries.some((e) => e.name === "capture.json")) &&
        entries.every(
          (f) => f.isFile() && /^(?:capture\.json|\d+\.jpg)$/.test(f.name),
        ),
      "Unexpected files under " + target,
    );
  }
  // Preserve the previous complete take until all checks on its replacement
  // have passed. Clean up failed captures and their large JPEGs as well.
  const temp = mkdtempSync(join(work, ".shoot-" + segment + "-"));
  const fresh = join(temp, "new");
  const previous = join(temp, "previous");
  let keepBackup = false;
  try {
    for (let attempt = 0; ; attempt++) {
      mkdirSync(fresh);
      try {
        await record(fresh, segment);
        break;
      } catch (error) {
        // A busy decoder or a burst of disk activity can cost frames.
        // Retry one segment, never the whole programme or game assertions.
        if (
          attempt ||
          !(
            error instanceof SlowCapture || error instanceof errors.TimeoutError
          )
        )
          throw error;
        console.warn(segment + ": retrying after " + error.message);
        rmSync(fresh, { recursive: true, force: true });
      }
    }
    const cover = join(temp, "cover.png");
    if (segment === "intro") renameSync(join(fresh, "cabinet.png"), cover);
    if (existsSync(target)) renameSync(target, previous);
    try {
      renameSync(fresh, target);
      if (segment === "intro") renameSync(cover, join(work, "cabinet.png"));
    } catch (error) {
      try {
        if (!existsSync(fresh)) renameSync(target, fresh);
        if (existsSync(previous)) renameSync(previous, target);
      } catch (restoreError) {
        keepBackup = true;
        throw new AggregateError(
          [error, restoreError],
          "Previous recording saved in " + temp,
          { cause: restoreError },
        );
      }
      throw error;
    }
  } finally {
    if (!keepBackup) rmSync(temp, { recursive: true, force: true });
  }
}

if (import.meta.main) await main();
