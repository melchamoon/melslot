import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { bonusFiles } from "./bonus-files.ts";
import { distributionFiles } from "./public-files.ts";
import { extname, join } from "node:path";
import { strict as assert } from "node:assert";
import {
  bonusCredit,
  soundCredit,
  soundSource,
  rareNavCredit,
  rareNavSource,
  rareNavLicense,
  hungryGuyCredit,
  hungryGuySource,
  musicCredits,
} from "../src/credits.ts";
type Archive = Record<string, [mime: string, data: string]>;
const mime: Record<string, string> = {
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".mp4": "video/mp4",
  ".parody": "application/octet-stream",
  ".mp3": "audio/mpeg",
  ".score": "application/octet-stream",
  ".sfx": "application/octet-stream",
  ".encore": "application/octet-stream",
  ".woff2": "font/woff2",
  ".txt": "text/plain;charset=utf-8",
};
// Vite adds a hash to the names of the banks, of which there is one each.
const single: Record<string, string> = {
  ".score": "stage.score",
  ".sfx": "cabinet.sfx",
};
const files: Archive = {};
const paths = distributionFiles("dist");
const packedSongs = bonusFiles(paths);
for (const path of paths) {
  const type = mime[extname(path)];
  if (!type || path.startsWith("icon-")) continue;
  const key = single[extname(path)] ?? packedSongs.get(path) ?? path;
  assert(!Object.hasOwn(files, key), "Duplicate portable asset: " + key);
  files[key] = [type, readFileSync("dist/" + path, "base64")];
}
const source = readFileSync("dist/index.html", "utf8");
const style = source.match(/<link rel="stylesheet"[^>]+href="([^"]+)">/);
const counter = source.match(/<script>[^]+?stopStartupBar[^]+?<\/script>\s*/);
const script = source.match(
  /<script type="module"[^>]+src="([^"]+)"><\/script>/,
);
assert(style && script, "Expected one Vite entry and stylesheet");
assert(counter, "Expected the script that moves the bar of the loading screen");
const css = readFileSync("dist/" + style[1], "utf8");
const js = readFileSync("dist/" + script[1], "utf8");
for (const [, key] of css.matchAll(/url\(\.\.\/([^)]+)\)/g))
  assert(files[key], key);
function unpack(assets: Archive, styles: string) {
  const urls: Record<string, string> = {};
  Object.assign(globalThis, { melslotFiles: urls });
  for (const [key, [type, encoded]] of Object.entries(assets)) {
    const bytes = atob(encoded),
      array = new Uint8Array(bytes.length);
    for (let i = 0; i < bytes.length; i++) array[i] = bytes.charCodeAt(i);
    urls[key] = URL.createObjectURL(new Blob([array], { type }));
  }
  const sheet = document.createElement("style");
  sheet.textContent = styles.replace(
    /url\(\.\.\/([^)]+)\)/g,
    (_, key) => "url(" + urls[key] + ")",
  );
  document.head.append(sheet);
  document.currentScript?.remove();
}
// Keep the notices in the document itself when the HTML is copied alone.
const notices = [
  bonusCredit,
  soundCredit + " " + soundSource,
  hungryGuyCredit + " " + hungryGuySource,
  rareNavCredit + " (" + rareNavLicense + ") " + rareNavSource,
  ...musicCredits.flatMap(({ label, songs }) => [
    label + " " + soundSource,
    ...songs.map(({ name, url }) => name + " " + url),
  ]),
  "Red and blue sevens redesigned with Gemini using the Melchamo mascot as a reference.",
  ...["Dela", "Rock", "Dot"].map((name) =>
    readFileSync("dist/fonts/Kit" + name + "-OFL.txt", "utf8"),
  ),
  readFileSync("dist/fonts/OFL.txt", "utf8"),
  readFileSync("dist/licenses/noble-ciphers.txt", "utf8"),
]
  .join("\n")
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;");
const html = source
  // All files are part of the page, so there is no progress to show.
  .replace(counter[0], "")
  // The loading screen shows before the script has unpacked the files.
  .replace(/(<img[^>]+src=")\.\/([^"]+)/g, (_, tag: string, path: string) => {
    const [type, data] = files[path];
    return `${tag}data:${type};base64,${data}`;
  })
  .replace(
    "</body>",
    () => '<pre id="notices" hidden>' + notices + "</pre>\n</body>",
  )
  .replace(style[0], "")
  .replace(/<link rel="(?:apple-touch-icon|manifest)"[^>]+>/g, "")
  .replace(
    "./icon-192.png",
    "data:image/png;base64," + readFileSync("dist/icon-192.png", "base64"),
  )
  .replace(
    script[0],
    () =>
      "<script>(" +
      unpack.toString() +
      ")(" +
      JSON.stringify(files) +
      "," +
      JSON.stringify(css) +
      ')</script>\n<script type="module">' +
      js.replace(/<\/script/gi, "<\\/script") +
      "</script>",
  );
const directory = process.argv[2] ?? "standalone";
mkdirSync(directory, { recursive: true });
const output = join(directory, "melslot.html");
writeFileSync(output, html);
console.log(
  output,
  Math.round((Buffer.byteLength(html) / 1048576) * 10) / 10,
  "MiB",
);
