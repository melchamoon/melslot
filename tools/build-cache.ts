import { lengths } from "../src/engine/parody-lengths.ts";
import { install } from "./worker.ts";
import { trackNames } from "../src/tracks.ts";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { bonusFiles } from "./bonus-files.ts";
import { distributionFiles } from "./public-files.ts";
const files = distributionFiles("dist")
  .filter((f) => f !== "sw.js" && f !== "files.json")
  .sort();
// Refuse to publish local controls, even in an unreferenced chunk.
const debugUI = new RegExp(
  [
    "debugPanel|debugToggle|autoLimit|autoPause|autoSpeed|reelWait|data-demo|data-preview|data-startup|オート開始|元に戻す|debugMain",
    "data-draw=|data-edit=|data-visit=|data-talk|drawFields|queueFlag|undoReset|drawSummary|previewCredit|previewGuide|cancelCreditPreview",
  ].join("|"),
);
const publicTracks = new Set(
  trackNames.map((track) => "audio/" + track + ".mp3"),
);
if (files.filter((path) => path.endsWith(".score")).length !== 1)
  throw Error(
    "遊技用の楽曲パックが見つかりません。python3 tools/private-assets.py で非公開音源を復元してください",
  );
// The basic sounds are part of the program. The others are shipped as one bank,
// never as originals.
const effects = readFileSync("assets/cabinet.sfx");
const shipped = files.filter((path) => path.endsWith(".sfx"));
if (shipped.length !== 1 || !readFileSync("dist/" + shipped[0]).equals(effects))
  throw Error(
    "配信する効果音パックは assets/cabinet.sfx だけです: " +
      (shipped.join(", ") || "なし"),
  );
bonusFiles(files);
for (const id of Object.keys(lengths))
  publicTracks.add("audio/" + id + ".parody");
for (const path of publicTracks) {
  if (!files.includes(path)) throw Error("楽曲が見つかりません " + path);
}
// Save what a player waits for the longest first. The page goes last, since it
// marks the version as whole.
const rank = (path: string) => {
  if (path === "index.html") return 3;
  if (/\.(?:encore|mp3)$/.test(path)) return 0;
  return path.endsWith(".mp4") ? 1 : 2;
};
const saved: [path: string, hash: string][] = [];
for (const path of files.toSorted((a, b) => rank(a) - rank(b))) {
  const file = path.replaceAll("\\", "/");
  if (
    /\.(?:wav|ogg|opus)$/i.test(file) ||
    (/\.(?:mp3|parody)$/i.test(file) && !publicTracks.has(file))
  )
    throw Error("配信対象に単体の音源が含まれています " + path);
  const content = readFileSync("dist/" + path);
  if (/\.(?:js|css|html)$/.test(path) && debugUI.test(content.toString()))
    throw Error("本番ファイルにデバッグ用の操作が含まれています " + path);
  saved.push([file, createHash("sha256").update(content).digest("hex")]);
}
writeFileSync("dist/files.json", JSON.stringify(saved) + "\n");
writeFileSync("dist/sw.js", `(${install.toString()})(self);\n`);
