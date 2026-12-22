import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { git, quickCoverage } from "../tools/e2e-quick.ts";
import { runE2e } from "../tools/e2e-run.ts";
import { e2eConfig } from "../tools/e2e-config.ts";
import { localPort, productionPort } from "../e2e/ports.ts";

const target = "e2e/bonus-result.spec.ts";

function runnerFixture(wait = 2000) {
  let time = 0;
  let released = false;
  const logs: string[] = [];
  const lines: string[] = [];
  const calls: string[][] = [];
  const runner: Parameters<typeof runE2e>[1] = {
    cwd: process.cwd(),
    ci: false,
    now: () => time,
    acquire: async () => {
      time += wait;
      return () => {
        released = true;
      };
    },
    launch: async (args) => {
      calls.push(args);
      time += 1000;
      return { exitCode: 4, signal: null };
    },
    head: () => {
      time += 200;
      return "abc";
    },
    append: (line) => lines.push(line),
    log: (message) => logs.push(message),
  };
  return { runner, calls, logs, lines, released: () => released };
}

await test("開始から終了までの3区間を計測し、失敗コードを返してロックを解放する", async () => {
  const { runner, lines, calls, logs, released } = runnerFixture();
  assert.equal(await runE2e([target], runner), 4);
  assert.deepEqual(calls, [[target]]);
  assert.equal(lines.length, 1);
  const { startedAt, ...record } = JSON.parse(lines[0]);
  assert.equal(typeof startedAt, "string");
  assert.deepEqual(record, {
    head: "abc",
    mode: "custom",
    selectedFiles: 1,
    reason: null,
    waitMs: 2000,
    runMs: 1000,
    totalMs: 3200,
    exitCode: 4,
    signal: null,
  });
  assert.match(logs[0], /終了コード 4.*2\.000 秒.*1\.000 秒.*3\.200 秒/);
  assert.ok(released());
});

await test("起動例外や保存不能でも結果を一度だけ記録し、ロックを解放する", async () => {
  const { runner, logs, lines, released } = runnerFixture(0);
  runner.launch = () => {
    throw new Error("spawn failed");
  };
  assert.equal(await runE2e([target], runner), 1);
  assert.equal(lines.length, 1);
  assert.equal(JSON.parse(lines[0]).waitMs, 0);
  assert.match(logs[0], /spawn failed/);
  assert.ok(released());

  const second = runnerFixture();
  second.runner.append = () => {
    throw new Error("write failed");
  };
  assert.equal(await runE2e([target], second.runner), 4);
  assert.match(second.logs.at(-1) ?? "", /保存できませんでした/);
  assert.ok(second.released());
});

await test("CI の通常引数を透過し、計測の表示と追記を省く", async () => {
  const { runner, calls, logs, lines, released } = runnerFixture();
  runner.ci = true;
  runner.head = () => assert.fail("CI では HEAD を記録しない");
  const args = [
    "--project=chrome",
    "--shard=1/4",
    "--workers=1",
    "--reporter=list",
    "a b",
  ];
  assert.equal(await runE2e(args, runner), 4);
  assert.deepEqual(calls, [args]);
  assert.deepEqual(logs, []);
  assert.deepEqual(lines, []);
  assert.ok(released());
});

await test("--quick と他の引数の併用はロックを取らずにエラーにする", async () => {
  const { runner, logs } = runnerFixture();
  runner.acquire = () => assert.fail("ロックを取得した");
  assert.equal(await runE2e(["--quick", "--list"], runner), 1);
  assert.match(logs[0], /併用できません/);
});

await test("--focus の重複・併用・CI での指定はロックを取らずにエラーにする", async () => {
  const { runner, logs, lines } = runnerFixture();
  runner.acquire = () => assert.fail("ロックを取得した");
  for (const args of [
    ["--focus", "--focus"],
    ["--quick", "--focus"],
    ["--focus", "--quick"],
    ["--focus", "--project=chrome"],
  ]) {
    assert.equal(await runE2e(args, runner), 1);
    assert.match(logs.at(-1) ?? "", /併用できません/);
  }
  runner.ci = true;
  assert.equal(await runE2e(["--focus"], runner), 1);
  assert.match(logs.at(-1) ?? "", /ローカル開発専用/);
  assert.deepEqual(lines, []);
});

function lockFixture(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "melslot-lock-"));
  const first = join(root, "first");
  const second = join(root, "second");
  const children = new Set<ReturnType<typeof spawn>>();
  t.after(async () => {
    for (const child of children) {
      const closed = once(child, "close");
      child.kill("SIGTERM");
      await closed;
    }
    rmSync(root, { recursive: true, force: true });
  });
  mkdirSync(first);
  const run = (...args: string[]) =>
    git(first, ...args)
      .toString()
      .trim();
  run("init", "-b", "main");
  run("config", "user.name", "e2e test");
  run("config", "user.email", "e2e@example.invalid");
  run("config", "core.hooksPath", "/dev/null");
  writeFileSync(join(first, ".gitignore"), "node_modules/\n");
  const coverage = quickCoverage[0];
  for (const file of [...coverage.changed, ...coverage.specs]) {
    const path = join(first, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, "");
  }
  writeFileSync(join(first, "e2e/other.spec.ts"), "");
  run("add", ".");
  run("commit", "-m", "base");
  run("update-ref", "refs/remotes/origin/main", run("rev-parse", "HEAD"));
  run("worktree", "add", "--detach", second);
  const common = join(first, ".git");
  const lock = join(common, "melslot-e2e.lock");
  const records = () =>
    readFileSync(join(common, "melslot-e2e.jsonl"), "utf8")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
  const fake = (cwd: string, code: string) => {
    const folder = join(cwd, "node_modules", ".bin");
    mkdirSync(folder, { recursive: true });
    const path = join(folder, "playwright");
    writeFileSync(path, "#!/usr/bin/env node\n" + code);
    chmodSync(path, 0o755);
    return path;
  };
  const start = (cwd: string, ...args: string[]) => {
    const child = spawn(
      process.execPath,
      [resolve("tools/e2e-lock.ts"), ...args],
      {
        cwd,
        env: { ...process.env, CI: "", GITHUB_ACTIONS: "" },
      },
    );
    children.add(child);
    let output = "";
    const collect = (data: string) => {
      output += data;
    };
    child.stdout.setEncoding("utf8").on("data", collect);
    child.stderr.setEncoding("utf8").on("data", collect);
    let done = false;
    const closed = once(child, "close").then(([code, signal]) => {
      done = true;
      children.delete(child);
      return { code, signal, output };
    });
    const seen = async (pattern: RegExp) => {
      while (!pattern.test(output)) {
        assert.ok(!done, output);
        await new Promise((next) => setTimeout(next, 20));
      }
    };
    return { child, closed, seen };
  };
  return { first, second, lock, records, fake, start };
}

await test("確認済みの quick 選択はローカル実行だけ専用設定を使う", async (t) => {
  const { second } = lockFixture(t);
  writeFileSync(join(second, "src/styles/bonus-result.css"), "changed");
  const { runner, calls, logs } = runnerFixture();
  runner.cwd = second;

  assert.equal(await runE2e(["--quick"], runner), 4);
  const [project, config, ...specs] = calls[0];
  assert.equal(project, "--project=chrome");
  assert.equal(config, "--config=playwright.quick.config.ts");
  assert.equal(specs.length, 4);
  assert.ok(logs.includes("e2e:quick: ビルド範囲 ローカル版のみ"));

  runner.ci = true;
  assert.equal(await runE2e(["--quick"], runner), 4);
  assert.deepEqual(calls[1], [project, ...specs]);
  runner.ci = false;
  const manual = [project, "e2e/bonus-result.spec.ts"];
  assert.equal(await runE2e(manual, runner), 4);
  assert.deepEqual(calls[2], manual);
  assert.equal(await runE2e([project], runner), 1);

  writeFileSync(join(second, "unmapped.ts"), "");
  assert.equal(await runE2e(["--quick"], runner), 1);
  assert.equal(calls.length, 3);
  assert.ok(logs.some((line) => line.includes("未登録の変更")));
  runner.ci = true;
  assert.equal(await runE2e(["--quick"], runner), 4);
  assert.deepEqual(calls[3], [project]);
});

function callsFilePattern(root: string, file: string) {
  const path = join(realpathSync(root), file).replaceAll(".", "\\.");
  return "/^" + path + "$/";
}

await test("focus の実行範囲、ビルド設定、記録件数を判定ごとに切り替える", async (t) => {
  const { second } = lockFixture(t);
  const { runner, calls, logs, lines, released } = runnerFixture();
  runner.cwd = realpathSync(second);
  const project = "--project=chrome";
  const config = "--config=playwright.quick.config.ts";
  const spec = callsFilePattern(second, "e2e/bonus-result.spec.ts");

  assert.equal(await runE2e(["--focus"], runner), 0);
  assert.equal(calls.length, 0);
  assert.match(logs.at(-1) ?? "", /省略/);

  writeFileSync(join(second, "src/styles/bonus-result.css"), "changed");
  assert.equal(await runE2e(["--focus"], runner), 4);
  assert.deepEqual(calls[0].slice(0, 3), [project, config, spec]);
  assert.equal(calls[0].length, 6);

  writeFileSync(join(second, "e2e/bonus-result.spec.ts"), "changed");
  assert.equal(await runE2e(["--focus"], runner), 4);
  assert.deepEqual(calls[1], [project, ...calls[0].slice(2)]);

  writeFileSync(join(second, "src/unmapped.ts"), "");
  assert.equal(await runE2e(["--focus"], runner), 4);
  assert.deepEqual(calls[2], [project, spec]);
  assert.ok(
    logs.some((line) => line.includes("対応表にある未編集の試験は対象外")),
  );

  writeFileSync(join(second, "e2e/fixtures.ts"), "");
  assert.equal(await runE2e(["--focus"], runner), 1);
  assert.equal(calls.length, 3);
  assert.ok(logs.some((line) => line.includes("絞り込めません")));
  assert.ok(
    logs.some((line) =>
      line.includes("ビルド範囲 ローカル版・本番版・単体 HTML"),
    ),
  );
  assert.deepEqual(
    lines.map((line) => {
      const { mode, selectedFiles, runMs, exitCode } = JSON.parse(line);
      return { mode, selectedFiles, runMs, exitCode };
    }),
    [
      { mode: "focus-skipped", selectedFiles: null, runMs: 0, exitCode: 0 },
      { mode: "focus-selected", selectedFiles: 4, runMs: 1000, exitCode: 4 },
      { mode: "focus-selected", selectedFiles: 4, runMs: 1000, exitCode: 4 },
      { mode: "focus-changed", selectedFiles: 1, runMs: 1000, exitCode: 4 },
      { mode: "focus-full", selectedFiles: null, runMs: 0, exitCode: 1 },
    ],
  );
  assert.ok(released());
});

await test("専用設定は通常設定とサーバーの構成だけが異なる", () => {
  const { webServer: quickServers, ...quick } = e2eConfig("local");
  const { webServer: normalServers, ...normal } = e2eConfig("both");
  assert.deepEqual(quick, normal);
  assert.ok(Array.isArray(quickServers) && Array.isArray(normalServers));
  assert.deepEqual(quickServers, normalServers.slice(0, 1));
  assert.equal(normalServers.length, 2);
  assert.equal(quickServers[0].port, localPort);
  assert.match(
    quickServers[0].command,
    /^npm run build:local && .*dist-local$/,
  );
  assert.equal(normalServers[1].port, productionPort);
  assert.match(
    normalServers[1].command,
    /^npm run build:bundle && node tools\/portable\.ts && .*dist$/,
  );
});

for (const mode of ["quick", "focus"]) {
  await test(
    `${mode} は共通ロックで排他し、待機中の変更を選び、中断後も再取得できる`,
    { timeout: 15_000 },
    async (t) => {
      const { first, second, lock, records, fake, start } = lockFixture(t);
      fake(first, 'console.log("holder ready"); process.stdin.resume();');
      fake(
        second,
        "console.log(JSON.stringify(process.argv.slice(2))); process.exitCode = 3;",
      );
      if (mode === "focus") {
        writeFileSync(join(first, "src/unmapped.ts"), "");
        writeFileSync(join(first, "e2e/bonus-result.spec.ts"), "changed");
      }
      const holder = start(
        first,
        ...(mode === "focus" ? ["--focus"] : [target]),
      );
      await holder.seen(/holder ready/);
      const next = start(second, "--" + mode);
      await next.seen(/他のブラウザテストの終了を待っています/);
      const spec = "e2e/added.spec.ts";
      writeFileSync(join(second, spec), "");
      if (mode === "focus") writeFileSync(join(second, "src/unmapped.ts"), "");
      assert.ok(holder.child.kill("SIGTERM"));
      const stopped = await holder.closed;
      assert.equal(stopped.code, 1, stopped.output);
      assert.equal(stopped.signal, null, stopped.output);
      const selected = await next.closed;
      assert.equal(selected.code, 3, selected.output);
      assert.ok(
        selected.output.includes(
          JSON.stringify([
            "test",
            "--project=chrome",
            mode === "focus"
              ? callsFilePattern(second, spec)
              : "//e2e/added\\.spec\\.ts$/",
          ]),
        ),
        selected.output,
      );
      assert.ok(!existsSync(lock));
      const rows = records();
      assert.equal(rows.length, 2);
      assert.equal(rows[0].signal, "SIGTERM");
      if (mode === "focus") assert.equal(rows[0].mode, "focus-changed");
      assert.equal(
        rows[1].mode,
        mode === "focus" ? "focus-changed" : "quick-selected",
      );
      assert.equal(rows[1].waitMs > 0, true);
      assert.equal(rows[1].selectedFiles, 1);
    },
  );
}

for (const mode of ["quick", "focus"]) {
  await test(
    `回復したロックを起動失敗と ${mode} 省略のどちらでも解放する`,
    { timeout: 10_000 },
    async (t) => {
      const { first, lock, records, fake, start } = lockFixture(t);
      const missing = fake(first, "");
      rmSync(missing);
      mkdirSync(lock);
      writeFileSync(
        join(lock, "owner.json"),
        JSON.stringify({ pid: 0, cwd: first, started: "" }),
      );
      const args = mode === "focus" ? ["--focus"] : [target];
      const spec = join(first, "e2e/bonus-result.spec.ts");
      if (mode === "focus") writeFileSync(spec, "changed");
      const failed = await start(first, ...args).closed;
      assert.equal(failed.code, 1, failed.output);
      assert.match(failed.output, /ENOENT/);
      assert.ok(!existsSync(lock));
      if (mode === "focus") writeFileSync(spec, "");
      const skipped = await start(first, "--" + mode).closed;
      assert.equal(skipped.code, 0, skipped.output);
      assert.match(skipped.output, /実行を省略/);
      assert.ok(!existsSync(lock));
      const rows = records();
      assert.equal(rows.length, 2);
      assert.equal(rows[0].exitCode, 1);
      assert.equal(rows[1].mode, mode + "-skipped");
      assert.equal(rows[1].reason, "差分なし");
      assert.equal(rows[1].runMs, 0);
    },
  );
}
