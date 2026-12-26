import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import test from "node:test";
import { choices, prepareParody } from "../src/debug/parody.ts";
import { initial, start } from "../src/engine/game.ts";
import { lengths } from "../src/engine/parody-lengths.ts";
import { shrineFiles, upcoming } from "../src/scene-files.ts";
import { publishable } from "../tools/public-files.ts";

await test("全試写で抽選前の先読み候補と開始時の演出が一致し、未登録・欠落の画像がない", () => {
  const pictures = new Set<string>();
  const ids = new Set<string>();
  for (const key of Object.keys(choices)) {
    const { state } = prepareParody(initial(), key)!;
    const before = structuredClone(state);
    const [files] = upcoming(state);
    assert.deepEqual(state, before);
    assert(start(state, "middleCherry", () => 0.98));
    assert(state.parody);
    const id = state.parody.id;
    ids.add(id);
    assert.equal(files.audio, "audio/" + id + ".parody");
    for (const path of Object.values(files.pictures)) pictures.add(path);
    for (const name of files.fonts ?? [])
      assert(existsSync("public/fonts/" + name + ".woff2"), name);
    assert.deepEqual(upcoming(state), []);
  }
  assert.deepEqual(ids, new Set(Object.keys(lengths)));
  const disk = readdirSync("public/parody", {
    recursive: true,
    encoding: "utf8",
  })
    .filter(
      (path) => publishable(path) && /\.(png|webp|jpe?g|avif|svg)$/i.test(path),
    )
    .map((path) => "parody/" + path);
  assert.deepEqual(pictures, new Set(disk));
});

await test("神社は初当たり前の90Gから優先し、当選後は候補から外す", () => {
  const s = initial();
  s.games = s.since = 89;
  assert(!upcoming(s).includes(shrineFiles));
  s.games = s.since = 90;
  assert.equal(upcoming(s)[0], shrineFiles);
  for (const file of Object.values(shrineFiles.pictures))
    assert(existsSync("public/" + file), file);
  s.hits = 1;
  assert(!upcoming(s).includes(shrineFiles));
});
