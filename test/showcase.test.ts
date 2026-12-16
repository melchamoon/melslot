import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import test, { type TestContext } from "node:test";
import release from "../tools/showcase/release.json" with { type: "json" };
import { checkEngraving } from "../tools/showcase/capture/observe.ts";
import { rehearse } from "../tools/showcase/capture/rehearse.ts";
import { capturePreview } from "../tools/showcase/capture/run.ts";
import { segments } from "../tools/showcase/capture/segments.ts";
import { checkCapabilities } from "../tools/showcase/preflight.ts";
import {
  media,
  products,
  recordSegments,
  stageRelease,
} from "../tools/showcase/staging.ts";

await test("線画だけが毎秒15回、3秒45回点滅する素材を収録する", () => {
  const art = {
    duration: 0.0666667,
    iterations: 45,
    isolated: true,
    rect: [0, 0, 960, 540],
  };
  checkEngraving(art);
  assert.throws(() => checkEngraving({ ...art, duration: 0.1 }));
  assert.throws(() => checkEngraving({ ...art, iterations: 30 }));
  assert.throws(() => checkEngraving({ ...art, isolated: false }));
  assert.throws(() => checkEngraving(undefined));
});

function scratch(t: TestContext) {
  const root = mkdtempSync(resolve(tmpdir(), "melslot release "));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

await test("別の収録が使用中のポートを避け、各自の dist-local を配信する", async (t) => {
  const urls = new Map<string, string>();
  for (const name of ["first", "second"]) {
    const root = scratch(t);
    mkdirSync(join(root, "dist-local"));
    writeFileSync(join(root, "dist-local/index.html"), name);
    const server = await capturePreview(root);
    t.after(() => server.close());
    const url = server.resolvedUrls?.local[0];
    assert(url);
    assert.equal(new URL(url).hostname, "127.0.0.1");
    assert(server.config.preview.port > 0);
    assert(Number(new URL(url).port) >= server.config.preview.port);
    urls.set(url, name);
  }
  assert.equal(urls.size, 2);
  for (const [url, name] of urls)
    assert.equal(await (await fetch(url)).text(), name);
});

await test("本体と制作キットを含む14点をZIP化し、3本55章を共通の一覧で管理する", () => {
  assert.equal(products.length, 15);
  assert.equal(new Set(products).size, 15);
  assert(products.includes(release.archive));
  assert.equal(new Set(release.films.map((f) => f.id)).size, 3);
  assert.equal(
    release.films.reduce((sum, f) => sum + f.chapters, 0),
    55,
  );
  assert.equal(media.length, 7);
  const files = readdirSync("tools/showcase", {
    recursive: true,
    encoding: "utf8",
  });
  const mediaFile =
    /\.(?:blend\d*|sfx|encore|score|zip|mp4|webm|png|jpe?g|webp|mp3|wav|woff2)$/i;
  assert.deepEqual(
    files.filter((file) => mediaFile.test(file)),
    [],
  );
  for (const file of [".gitignore", ".vercelignore"]) {
    const lines = readFileSync(file, "utf8").split(/\r?\n/);
    assert(lines.includes("standalone/"), file);
  }
});

await test("収録用の全15区間をゲームの抽選・保存・復元・入力順で無音のまま検証する", async () => {
  assert.equal(segments.length, 15);
  assert.equal(new Set(segments).size, 15);
  for (const segment of segments) {
    const { start, end } = await rehearse(segment);
    assert.equal(start.sound, false, segment);
    assert(start.s.games < end.games, segment);
    assert.equal(end.spin, null, segment);
    if (segment === "drive") assert.equal(end.left, 1412);
  }
});

await test("7を決めるレバーで実機のボーナス曲を選び、青の上乗せ中も維持する", async () => {
  const original = "originalBonus";
  const cues: Partial<Record<string, string[]>> = {
    intro: ["notice", ...Array<string>(6).fill("prologueBonus"), "result"],
    double: ["notice", "live", original, original],
    lock: ["notice"],
    red: ["singleBonus", "singleBonus"],
    premium: ["notice", "live", ...Array<string>(10).fill("blueBonus")],
    story: [original, "result"],
    drive: [
      "notice",
      ...Array<string>(8).fill("driveBonus"),
      original,
      original,
      original,
    ],
  };
  for (const segment of segments) {
    const { bonusMusic } = await rehearse(segment);
    assert.deepEqual(bonusMusic, cues[segment] ?? [], segment);
  }
});

await test("DUALの確定と最初のレバーを分け、両区間の実際の上乗せだけに音を付ける", async () => {
  const { duets, end } = await rehearse("drive");
  assert.equal(end.bonusProgress?.games, 12);
  assert.equal(end.bonusProgress?.paid, 20);
  assert.deepEqual(duets[0], { lever: "jackpot", gain: undefined });
  assert.deepEqual(duets[1], { lever: "rise", gain: undefined });
  assert.deepEqual(duets[2], { lever: "sirenHigh", gain: undefined });
  assert(duets.slice(3).every((row) => !row.lever));
  const draws = duets.slice(3).map((row) => row.gain);
  const values = [100, 100, 300, 50, 100, 150, 500, 30, 100, 0];
  let total = 0;
  assert.deepEqual(
    draws,
    values.map((added, i) => {
      total += added;
      return {
        mode: i < 7 ? "legend" : "bonus",
        added,
        total,
        note: !added
          ? ""
          : added < 100
            ? "overlayResultSmallB"
            : added < 300
              ? "overlayResultMediumB"
              : "overlayResultLargeB",
      };
    }),
  );
});

await test("配布動画の3つの決着画は演出だけを選び、従来のSTの結果・収支を変えない", async () => {
  const original = new Map([
    [0.1303001, 0.1303],
    [0.43069000075, 0.43069],
    [0.81220000045, 0.8122],
  ]);
  const before = Math.random;
  for (const [id, story, total, level, cut] of [
    ["intro", "count", 2, 1, "none"],
    ["double", "unison", 6, 5, "none"],
    ["story", "answer", 5, 4, "normal"],
  ] as const) {
    const baseline = await rehearse(id, (n) => original.get(n) ?? n);
    const selected = await rehearse(id);
    assert.deepEqual(selected.endings, [{ story, total, level, cut }]);
    assert.deepEqual(selected.lights, [1, 2, 3, 4, 5].slice(0, level));
    assert.deepEqual(
      selected.sounds,
      ["session", "session", "session", "session", "hotCut"].slice(0, level),
    );
    assert.deepEqual(selected.start, baseline.start);
    assert.deepEqual(selected.end, baseline.end);
    assert.equal(Math.random, before);
  }
});

function take(root: string, part: string, source = "a", recording = "b") {
  const dir = join(root, "hd-" + part);
  mkdirSync(dir);
  writeFileSync(
    join(dir, "capture.json"),
    JSON.stringify({
      source: source.repeat(64),
      recording: recording.repeat(64),
    }),
  );
  for (const file of [
    "1.jpg",
    "0002.jpg",
    "cut.jpg",
    "lamp-red.mjpeg",
    "10.mp4",
  ])
    writeFileSync(join(dir, file), file);
}

await test("収録と編集は1区間ずつ行い、編集を完了した区間の連番JPEGだけ消す", async (t) => {
  const root = scratch(t);
  const completed: string[] = [];
  await recordSegments(
    root,
    (part) => {
      assert.equal(part, segments[completed.length]);
      if (completed.length)
        assert(!existsSync(join(root, "hd-" + completed.at(-1), "1.jpg")));
      take(root, part);
      return Promise.resolve();
    },
    (part) => {
      assert(existsSync(join(root, "hd-" + part, "1.jpg")));
      completed.push(part);
      return Promise.resolve();
    },
  );
  assert.deepEqual(completed, segments);
  for (const part of segments)
    assert.deepEqual(readdirSync(join(root, "hd-" + part)).sort(), [
      "10.mp4",
      "capture.json",
      "cut.jpg",
      "lamp-red.mjpeg",
    ]);
});

await test("版の異なる本体とソースを連結せず、編集に失敗した区間の画像は後片付けまで保持する", async (t) => {
  for (const kind of ["recording", "source", "edit"]) {
    const root = scratch(t);
    await assert.rejects(
      recordSegments(
        root,
        (part) => {
          const second = part === segments[1];
          take(
            root,
            part,
            second && kind === "source" ? "e" : "a",
            second && kind === "recording" ? "f" : "b",
          );
          return Promise.resolve();
        },
        (part) => {
          if (kind === "edit") throw Error("edit failed");
          assert.equal(part, segments[0]);
          return Promise.resolve();
        },
      ),
      kind === "edit" ? /edit failed/ : /収録中にゲーム/,
    );
    assert(
      existsSync(
        join(root, "hd-" + segments[kind === "edit" ? 0 : 1], "1.jpg"),
      ),
    );
  }
});

await test("配布先に試写やセーブがあっても残し、メニュー更新では動画・ポスター・制作キットを変更しない", async (t) => {
  const root = scratch(t);
  const preview = join(root, "test.mp4");
  const save = join(root, "save.json");
  writeFileSync(preview, "preview");
  writeFileSync(save, "user");
  let temp = "";
  for (const menuOnly of [false, true]) {
    await stageRelease(root, menuOnly, (work, out) => {
      assert(isAbsolute(work) && isAbsolute(out));
      assert.notEqual(out, root);
      temp = work;
      for (const file of products) {
        const next = join(out, file);
        if (menuOnly && media.includes(file))
          assert.equal(readFileSync(next, "utf8"), "first");
        writeFileSync(next, menuOnly ? "second" : "first");
      }
      return Promise.resolve();
    });
    assert(!existsSync(temp));
    assert.equal(readFileSync(preview, "utf8"), "preview");
    assert.equal(readFileSync(save, "utf8"), "user");
    for (const file of products)
      assert.equal(
        readFileSync(join(root, file), "utf8"),
        menuOnly && !media.includes(file) ? "second" : "first",
        file,
      );
  }
  assert.equal(readdirSync(root).length, products.length + 2);
});

await test("失敗や成果物不足による部分的な公開を防ぎ、一時領域は片付ける", async (t) => {
  const root = scratch(t);
  const final = join(root, release.game);
  writeFileSync(final, "last release");
  let temp = "";
  await assert.rejects(
    stageRelease(root, true, () => assert.fail("missing media")),
    /通常ファイル/,
  );
  for (const fail of [false, true]) {
    await assert.rejects(
      stageRelease(root, false, (work, out) => {
        temp = work;
        writeFileSync(join(out, release.game), "unverified");
        if (fail) throw Error("render failed");
        return Promise.resolve();
      }),
      fail ? /render failed/ : /通常ファイル/,
    );
    assert(!existsSync(temp));
    assert.deepEqual(readdirSync(root), [release.game]);
    assert.equal(readFileSync(final, "utf8"), "last release");
  }
  mkdirSync(join(root, release.archive));
  await assert.rejects(
    stageRelease(root, false, () => assert.fail("unsafe destination")),
    /上書き/,
  );
});

await test(
  "既存ファイルへのリンクを成果物として上書きしない",
  { skip: process.platform === "win32" },
  async (t) => {
    const root = scratch(t);
    const save = join(root, "save.json");
    writeFileSync(save, "user");
    symlinkSync(save, join(root, release.game));
    await assert.rejects(
      stageRelease(root, false, () => assert.fail("unsafe destination")),
      /上書き/,
    );
    assert.equal(readFileSync(save, "utf8"), "user");
  },
);

await test("FFmpegの機能一覧は説明文を除外し、必要なエンコーダーを個別に調べる", () => {
  const codecs = " V....D libx264 text\n A..... aac mjpeg";
  assert.throws(() => checkCapabilities("encoders", codecs), /mjpeg/);
  checkCapabilities("encoders", codecs + "\n V..... mjpeg");
});
