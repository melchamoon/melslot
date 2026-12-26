import { lengths } from "../src/engine/parody-lengths.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { build } from "vite";
import { trackNames } from "../src/tracks.ts";

await test("Finder の管理ファイルは両ビルド・キャッシュ・単体版の内容に影響しない", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "melslot-public-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const put = (path: string, text = path) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  const compile = (mode: string, outDir: string) =>
    build({
      root,
      mode,
      configFile: resolve("vite.config.ts"),
      base: "./",
      build: { outDir },
      logLevel: "silent",
    });
  const pack = () => {
    for (const tool of ["build-cache", "portable"])
      execFileSync(process.execPath, [resolve("tools/" + tool + ".ts")], {
        cwd: root,
      });
    return ["dist/files.json", "standalone/melslot.html"].map((path) =>
      readFileSync(join(root, path), "utf8"),
    );
  };
  put(
    "index.html",
    '<link rel="stylesheet" href="/demo.css"><script>var stopStartupBar;</script>' +
      '<script type="module" src="/demo.js"></script>',
  );
  put("demo.css", "body{color:red}");
  put("demo.js", "console.log(SLOT_LOCAL_DEBUG)");
  const packs = [
    ["bonus.encore", "assets/bonus-abcdefgh.encore"],
    ["bonus-single.encore", "assets/bonus-single-uwxtzasp.encore"],
    ["bonus-blue.encore", "assets/bonus-blue-hjdgtypp.encore"],
    ["dual-drive.encore", "assets/dual-drive-abefijtu.encore"],
    ["bonus-prologue.encore", "assets/prologue-song-ghbtdjhq.encore"],
    ["cabinet.sfx", "assets/cabinet-qwmvkzxy.sfx"],
  ] as const;
  const keep = [
    ".well-known/config.json",
    ".DS_Store.txt",
    "assets/hero._2.png",
    "assets/song.score",
    ...packs.map(([, path]) => path),
    ...trackNames.map((track) => "audio/" + track + ".mp3"),
    "icon-192.png",
    "fonts/OFL.txt",
    ...["Rock", "Dot", "Dela"].map((name) => "fonts/Kit" + name + "-OFL.txt"),
    ...Object.keys(lengths).map((id) => "audio/" + id + ".parody"),
    "licenses/noble-ciphers.txt",
  ];
  for (const path of keep) put("public/" + path);
  for (const [key, path] of packs) put("assets/" + key, "public/" + path);
  await compile("production", "dist");
  const clean = pack();
  // The single file has nothing to wait for.
  assert.ok(!clean[1].includes("stopStartupBar"));
  // The packs of the bonuses come first. The page marks the copy as complete.
  const listed = [...clean[0].matchAll(/\["([^"]+)","[0-9a-f]{64}"\]/g)];
  assert.match(listed[0][1], /\.(?:encore|mp3)$/);
  assert.equal(listed.at(-1)?.[1], "index.html");
  for (const [key, path] of packs) {
    assert.ok(clean[0].includes(JSON.stringify(path)), path);
    const encoded = Buffer.from("public/" + path).toString("base64");
    const source = JSON.stringify(["application/octet-stream", encoded]);
    assert.ok(clean[1].includes(JSON.stringify(key) + ":" + source), key);
  }
  const skip = [
    ".DS_Store",
    "._icon-192.png",
    "assets/.DS_Store",
    "assets/._image.jpg",
    "assets/._song.score",
    "assets/._meta/nested.png",
  ];
  for (const path of skip) put("public/" + path);
  for (const [mode, dir] of [
    ["production", "dist"],
    ["debug", "dist-local"],
  ]) {
    await compile(mode, dir);
    for (const path of keep)
      assert.equal(
        readFileSync(join(root, dir, path), "utf8"),
        "public/" + path,
      );
    for (const path of skip) {
      assert.equal(existsSync(join(root, dir, path)), false, path);
      assert.equal(
        readFileSync(join(root, "public", path), "utf8"),
        "public/" + path,
      );
    }
  }
  // Finder can visit an already built dist between Vite and packaging.
  for (const path of skip) put("dist/" + path);
  assert.deepEqual(pack(), clean);
});
