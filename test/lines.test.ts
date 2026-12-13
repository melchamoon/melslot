import { test } from "node:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import assert from "node:assert/strict";
import { inspect } from "../tools/check-lines.ts";
await test("改行の有無や CRLF で行数の判定を変えない", () => {
  assert.deepEqual(inspect(""), []);
  for (const ending of ["", "\n", "\r\n"]) {
    const inspectLines = (count: number) =>
      inspect(Array(count).fill("//").join("\r\n") + ending);
    assert.deepEqual(inspectLines(600), []);
    assert.equal(inspectLines(601)[0].level, "warning");
    assert.equal(inspectLines(1000)[0].level, "warning");
    assert.equal(inspectLines(1001)[0].level, "error");
  }
});
await test("タブ幅4とUnicodeコードポイントで160文字まで許可し、全超過行の位置を報告する", () => {
  const line = "1\t" + "あ🥁".repeat(78);
  assert.deepEqual(inspect(line), []);
  const issues = inspect(["", line + "x", line, line + "y"].join("\n"));
  assert.deepEqual(
    issues.map((issue) => [issue.line, issue.level]),
    [
      [2, "error"],
      [4, "error"],
    ],
  );
  assert.match(issues[0].message, /161 characters/);
});

await test("Git のないアーカイブでは配布物や依存関係を除き、ルート・新規ディレクトリ・隠しファイルのソースを検査する", (t) => {
  const root = mkdtempSync(join(tmpdir(), "archive-check-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const filename = resolve("tools/check-lines.ts");
  const run = () =>
    spawnSync(process.execPath, [filename], {
      cwd: root,
      env: { ...process.env, PATH: "" },
      encoding: "utf8",
    });
  const write = (name: string, tooLong = true) => {
    const path = join(root, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, "x".repeat(tooLong ? 161 : 160));
  };
  for (const dir of [
    "node_modules",
    "tools/node_modules",
    "dist",
    "dist-local",
    "test-results",
    "standalone",
    "playwright-report",
    ".vercel",
    "assets/source",
  ])
    write(dir + "/ignored.js");
  write("index.html", false);
  write("new/subdir/extra.py");
  write("src/.future.ts");
  const failed = run();
  assert.equal(failed.status, 1);
  assert.match(failed.stderr, /extra\.py:1: error/);
  assert.match(failed.stderr, /\.future\.ts:1: error/);
  assert.doesNotMatch(failed.stderr, /ignored\.js/);
  assert.match(failed.stdout, /Checked 3 files. 0 warnings, 2 errors/);
  write("new/subdir/extra.py", false);
  write("src/.future.ts", false);
  const ok = run();
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /Checked 3 files. 0 warnings, 0 errors/);
});
