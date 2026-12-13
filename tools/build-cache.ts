import { install } from "./worker.ts";
import { bonusTitle } from "../src/bonus-track.ts";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
const files = readdirSync("dist", { recursive: true, encoding: "utf8" })
  .filter((f) => f !== "sw.js" && statSync("dist/" + f).isFile())
  .sort();
const worker = install.toString();
const hash = createHash("sha256").update(worker);
// Refuse to publish local controls, even in an unreferenced chunk.
const debugUI = new RegExp(
  [
    "debugPanel|debugToggle|autoLimit|autoPause|autoSpeed|data-demo|data-preview|強制フラグ|オート開始",
    "data-force-group|drawFields|queueFlag|useDetails|drawSummary|previewCredit|previewGuide|cancelCreditPreview",
  ].join("|"),
);
// The game embeds its cabinet sounds. Never ship the originals or a loose bank.
const privateAudio =
  /(?:^|\/)(?:[^/]+\.(?:sfx|wav|ogg|opus)|(?:power|power_up2|get|j_22|j_24)\.mp3)$/i;
if (files.filter((path) => path.endsWith(".score")).length !== 1)
  throw Error("遊技用の楽曲パックが見つかりません");
if (files.filter((path) => path.endsWith(".encore")).length !== 1)
  throw Error("ボーナス専用の楽曲パックが見つかりません");
for (const path of files) {
  const song =
    path.normalize("NFC").includes(bonusTitle) && path.endsWith(".mp3");
  if (song || privateAudio.test(path.replaceAll("\\", "/")))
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
