import {
  constants,
  copyFileSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  unlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import release from "./release.json" with { type: "json" };

import { segments } from "./capture/segments.ts";
export const media = [
  ...release.films.flatMap(({ movie, poster }) => [movie, poster]),
  release.studio,
];
const refresh = [release.game, ...release.menu, release.archive];
export const products = [...media, ...refresh];

function validate(names: string[]) {
  const invalid = names.find((name) => !/^[a-z0-9][a-z0-9_.-]*$/i.test(name));
  if (invalid !== undefined || new Set(names).size !== names.length)
    throw Error("release.json の出力名が不正または重複しています。");
}

validate(segments);
validate(products);

function requireFile(file: string) {
  const stats = lstatSync(file, { throwIfNoEntry: false });
  if (!stats?.isFile() || !stats.size)
    throw Error("空でない通常ファイルが必要です: " + file);
}

function requireDirectory(dir: string) {
  if (!lstatSync(dir).isDirectory())
    throw Error("作業先は通常のディレクトリにしてください: " + dir);
}

type SegmentTask = (part: string) => Promise<void>;

// A successful edit must not silently mix two builds from different takes.
function signature(work: string, part: string) {
  const root = join(work, "hd-" + part);
  requireDirectory(root);
  const file = join(root, "capture.json");
  requireFile(file);
  const data: unknown = JSON.parse(readFileSync(file, "utf8"));
  if (
    !data ||
    typeof data !== "object" ||
    !("recording" in data) ||
    !("source" in data)
  )
    throw Error("収録元の記録がありません: " + part);
  const { recording, source } = data;
  for (const value of [recording, source])
    if (typeof value !== "string" || !/^[a-f0-9]{64}$/.test(value))
      throw Error("収録元を確認できません: " + part);
  return JSON.stringify([recording, source]);
}

export async function recordSegments(
  work: string,
  capture: SegmentTask,
  edit: SegmentTask,
) {
  let expected;
  for (const part of segments) {
    await capture(part);
    const current = signature(work, part);
    expected ??= current;
    if (current !== expected)
      throw Error(
        "収録中にゲームが更新されました。最初から再生成してください: " + part,
      );
    await edit(part);
    discardImages(work, part);
  }
}

// Keep capture metadata, posters and key frames. Only discard source frames
// once the editor has saved the segment and its auxiliary files.
function discardImages(work: string, segment: string) {
  if (!segments.includes(segment)) throw Error("Unknown segment " + segment);
  const dir = join(work, "hd-" + segment);
  requireDirectory(dir);
  requireFile(join(dir, "capture.json"));
  for (const name of readdirSync(dir)) {
    if (/^\d+\.jpg$/.test(name)) unlinkSync(join(dir, name));
  }
}

function checkDestinations(destination: string, files: string[]) {
  requireDirectory(destination);
  for (const name of files) {
    const file = join(destination, name);
    const current = lstatSync(file, { throwIfNoEntry: false });
    if (current && !current.isFile()) throw Error("上書きできません: " + file);
  }
}

function replace(
  destination: string,
  out: string,
  backup: string,
  files: string[],
) {
  checkDestinations(destination, files);
  for (const name of files) requireFile(join(out, name));
  const installed = [];
  try {
    for (const name of files) {
      const target = join(destination, name);
      const prior = join(backup, name);
      const existed = !!lstatSync(target, { throwIfNoEntry: false });
      if (existed) renameSync(target, prior);
      installed.push({ target, prior, existed });
      renameSync(join(out, name), target);
    }
  } catch (error) {
    // A failed restore leaves its backup intact for manual recovery.
    const failures = [error];
    for (const { target, prior, existed } of installed.reverse()) {
      try {
        if (existed) renameSync(prior, target);
        else rmSync(target, { force: true });
      } catch (restoreError) {
        failures.push(restoreError);
      }
    }
    if (failures.length > 1)
      throw new AggregateError(failures, "旧版の退避先: " + backup, {
        cause: error,
      });
    throw error;
  }
}

export type Build = (work: string, out: string) => Promise<void>;

export async function stageRelease(
  destination: string,
  menuOnly: boolean,
  build: Build,
) {
  const output = resolve(destination);
  const files = menuOnly ? refresh : products;
  if (menuOnly) {
    requireDirectory(output);
    for (const input of media) requireFile(join(output, input));
  } else mkdirSync(output, { recursive: true });
  checkDestinations(output, files);

  // Stage next to the destination so publication never needs a cross-device
  // rename, even when TMPDIR is on an entirely different volume.
  const root = mkdtempSync(join(output, ".melslot-"));
  const out = join(root, "new");
  const backup = join(root, "prior");
  let preserve = false;
  try {
    mkdirSync(out);
    mkdirSync(backup);
    if (menuOnly) {
      for (const name of media)
        copyFileSync(
          join(output, name),
          join(out, name),
          constants.COPYFILE_FICLONE | constants.COPYFILE_EXCL,
        );
    }
    const work = mkdtempSync(resolve(tmpdir(), "melslot-recording-"));
    try {
      await build(work, out);
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
    try {
      replace(output, out, backup, files);
    } catch (error) {
      preserve = readdirSync(backup).length > 0;
      throw error;
    }
  } finally {
    if (!preserve) rmSync(root, { recursive: true, force: true });
  }
}
