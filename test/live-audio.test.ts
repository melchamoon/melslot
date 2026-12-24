import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { createServer } from "vite";
import { liveAudio } from "../tools/live-audio.ts";

const bank = "assets/cabinet.sfx";
const song = "public/audio/normal.mp3";

async function workspace(t: TestContext, follow: boolean) {
  const parent = realpathSync(mkdtempSync(join(tmpdir(), "melslot-audio-")));
  t.after(() => rmSync(parent, { recursive: true, force: true }));
  const root = join(parent, "melslot");
  const source = join(parent, "melslot-private-assets");
  const git = (cwd: string, ...args: string[]) =>
    execFileSync(
      "git",
      ["-c", "user.name=test", "-c", "user.email=test@localhost", ...args],
      { cwd, encoding: "utf8" },
    ).trim();
  for (const dir of [root, source]) {
    mkdirSync(join(dir, "assets"), { recursive: true });
    mkdirSync(join(dir, "public/audio"), { recursive: true });
    git(dir, "init", "--quiet");
  }
  const publish = (text: string) => {
    for (const name of [bank, song]) writeFileSync(join(source, name), text);
    git(source, "add", ".");
    git(source, "commit", "--quiet", "--no-verify", "-m", text);
    return git(source, "rev-parse", "HEAD");
  };
  const pin = (sha: string) =>
    writeFileSync(join(root, "private-assets.sha"), sha + "\n");
  mkdirSync(join(root, "tools"));
  copyFileSync(
    "tools/private-assets.py",
    join(root, "tools/private-assets.py"),
  );

  const first = publish("first");
  pin(first);
  for (const name of [bank, song])
    copyFileSync(join(source, name), join(root, name));

  const before = process.env.MELSLOT_AUDIO_PIN;
  if (follow) process.env.MELSLOT_AUDIO_PIN = first;
  else delete process.env.MELSLOT_AUDIO_PIN;
  t.after(() => {
    if (before === undefined) delete process.env.MELSLOT_AUDIO_PIN;
    else process.env.MELSLOT_AUDIO_PIN = before;
  });

  const server = await createServer({
    configFile: false,
    root,
    logLevel: "silent",
    appType: "custom",
    server: { middlewareMode: true, ws: false },
    plugins: [liveAudio()],
  });
  t.after(() => server.close());
  let reloads = 0;
  server.environments.client.hot.send = (...args: unknown[]) => {
    if (JSON.stringify(args).includes("full-reload")) reloads++;
  };
  // macOS can report files written just before the watcher started.
  await quiet();
  reloads = 0;
  return {
    publish,
    pin,
    write: (name: string, text: string) =>
      writeFileSync(join(root, name), text),
    read: (name: string) => readFileSync(join(root, name), "utf8"),
    reloads: () => reloads,
  };
}

async function until(ready: () => boolean) {
  const end = Date.now() + 15_000;
  while (!ready()) {
    assert.ok(Date.now() < end, "timed out");
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}
const quiet = () => new Promise((resolve) => setTimeout(resolve, 1500));

await test("音源の版が変わると、復元してからページを1回だけ読み込み直す", async (t) => {
  const work = await workspace(t, true);
  work.pin(work.publish("second"));
  await until(() => work.reloads() > 0);
  assert.equal(work.read(bank), "second");
  assert.equal(work.read(song), "second");
  await quiet();
  assert.equal(work.reloads(), 1);
});

await test("未公開の音源は上書きせず、元に戻すと新しい版に追従する", async (t) => {
  const work = await workspace(t, true);
  work.write(bank, "unpublished");
  await until(() => work.reloads() === 1);
  work.pin(work.publish("second"));
  await quiet();
  assert.equal(work.read(bank), "unpublished");
  assert.equal(work.read(song), "first");
  work.write(bank, "first");
  // The files are replaced one by one. The page reloads after the last one.
  await until(() => work.reloads() > 1);
  assert.equal(work.read(bank), "second");
  assert.equal(work.read(song), "second");
});

await test("npm run dev では復元せず、手元の音源の変更だけを反映する", async (t) => {
  const work = await workspace(t, false);
  work.pin(work.publish("second"));
  await quiet();
  assert.equal(work.read(bank), "first");
  assert.equal(work.reloads(), 0);
  work.write(song, "unpublished");
  await until(() => work.reloads() === 1);
});
