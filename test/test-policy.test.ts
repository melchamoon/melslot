import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { runE2e } from "../tools/e2e-run.ts";

const local = {
  ...process.env,
  CI: "true",
  GITHUB_ACTIONS: "",
  MELSLOT_E2E_SPECS: "",
};

await test("npm の全件コマンドは先頭で拒否し、CI=true だけでは解除しない", () => {
  const { scripts } = JSON.parse(readFileSync("package.json", "utf8"));
  for (const script of [scripts.test, scripts.check])
    assert.match(script, /^node tools\/require-actions\.ts && /);
  for (const value of ["", "false", "true"]) {
    const result = spawnSync(process.execPath, ["tools/require-actions.ts"], {
      env: { ...local, GITHUB_ACTIONS: value },
    });
    assert.equal(result.status, value === "true" ? 0 : 1);
  }
});

await test("手動の全件・対象不明・設定の差し替えはロック取得前に拒否する", async () => {
  const reject = () => assert.fail("ロックや Playwright を使わない");
  const all = readdirSync("e2e")
    .filter((file) => file.endsWith(".spec.ts"))
    .map((file) => "e2e/" + file);
  for (const args of [
    [],
    ["--project=chrome"],
    ["e2e/"],
    ["--grep", ".*"],
    all,
    [all[0], "-c", "other.ts"],
  ]) {
    assert.equal(
      await runE2e(args, {
        cwd: process.cwd(),
        ci: false,
        acquire: reject,
        launch: reject,
        head: reject,
        append: reject,
        now: reject,
        log: (message) => assert.match(message, /GitHub Actions/),
      }),
      1,
    );
  }
});

await test("両方の Playwright 設定で直接起動を拒否し、許可したファイルだけに一致する", () => {
  for (const config of ["playwright.config.ts", "playwright.quick.config.ts"]) {
    const script = `
      import config from "./${config}";
      import { resolve } from "node:path";
      const [pattern] = config.testMatch;
      if (!pattern.test(resolve("e2e/award-view.spec.ts")) ||
          pattern.test(resolve("e2e/other.spec.ts"))) process.exitCode = 1;
    `;
    for (const specs of ["", '["e2e/award-view.spec.ts"]']) {
      const result = spawnSync(
        process.execPath,
        ["--input-type=module", "-e", script],
        {
          env: { ...local, MELSLOT_E2E_SPECS: specs },
          encoding: "utf8",
        },
      );
      assert.equal(result.status, specs ? 0 : 1, result.stderr);
      if (!specs) assert.match(result.stderr, /npm run e2e/);
    }
  }
});

await test("両エージェントの PreToolUse は直接の全件起動を拒否し、対象指定を通す", () => {
  for (const file of [".codex/hooks.json", ".claude/settings.json"]) {
    const { hooks } = JSON.parse(readFileSync(file, "utf8"));
    const [rule] = hooks.PreToolUse;
    assert.equal(rule.matcher, "Bash");
    for (const [command, status] of [
      ["node --test", 2],
      ["cd . && CI=true node --test 'test/*.test.ts'", 2],
      ["node --test test/", 2],
      ["node --test test/e2e-run.test.ts > output.log", 0],
      ["echo ok\nnode --test test/*.test.ts", 2],
      ["npx playwright test --project=chrome", 2],
      ["node --test test/e2e-run.test.ts", 0],
      ["npm run e2e -- e2e/award-view.spec.ts", 0],
      ["echo 'node --test'", 0],
    ] as const) {
      const result = spawnSync("sh", ["-c", rule.hooks[0].command], {
        input: JSON.stringify({ tool_input: { command } }),
        encoding: "utf8",
      });
      assert.equal(result.status, status, command + result.stderr);
    }
  }
});
