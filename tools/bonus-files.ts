import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { bonusTracks } from "../src/bonus-track.ts";

// Vite can emit bonus-<hash> and bonus-blue-<hash>. Match the bytes, never
// a filename prefix. Both the service worker and portable HTML need every
// packed song exactly once, with no authoring MP3s or private directory.
export function bonusFiles(
  files: readonly string[],
  read: (path: string) => Uint8Array = readFileSync,
) {
  const hash = (file: string) =>
    createHash("sha256").update(read(file)).digest("hex");
  const tracks = Object.values(bonusTracks);
  const wanted = new Map(
    tracks.map(({ archive }) => [hash(join("assets", archive)), archive]),
  );
  if (wanted.size !== tracks.length)
    throw Error("ボーナス楽曲パックの内容が重複しています");
  const keys = new Map<string, string>();
  for (const path of files) {
    if (!path.endsWith(".encore")) continue;
    const fingerprint = hash(join("dist", path));
    const key = wanted.get(fingerprint);
    if (!key) throw Error("不明または重複したボーナス楽曲パック " + path);
    keys.set(path, key);
    wanted.delete(fingerprint);
  }
  if (wanted.size)
    throw Error(
      "ボーナス楽曲パックがありません " + [...wanted.values()].join(", "),
    );
  return keys;
}
