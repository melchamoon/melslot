import { install } from "./worker.ts";
import { trackNames } from "../src/tracks.ts";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { bonusFiles } from "./bonus-files.ts";
import { distributionFiles } from "./public-files.ts";
const files = distributionFiles("dist")
  .filter((f) => f !== "sw.js")
  .sort();
const worker = install.toString();
const hash = createHash("sha256").update(worker);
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
for (const path of publicTracks) {
  if (!files.includes(path)) throw Error("楽曲が見つかりません " + path);
}
for (const path of files) {
  const file = path.replaceAll("\\", "/");
  if (
    /\.(?:wav|ogg|opus)$/i.test(file) ||
    (/\.mp3$/i.test(file) && !publicTracks.has(file))
  )
    throw Error("配信対象に単体の音源が含まれています " + path);
  const content = readFileSync("dist/" + path);
  if (/\.(?:js|css|html)$/.test(path) && debugUI.test(content.toString()))
    throw Error("本番ファイルにデバッグ用の操作が含まれています " + path);
  hash.update(path).update(content);
}
const revision = hash.digest("hex").slice(0, 16);
writeFileSync(
  "dist/sw.js",
  `(${worker})(self,${JSON.stringify(files)},${JSON.stringify(revision)});\n`,
);
