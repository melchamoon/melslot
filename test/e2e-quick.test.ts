import assert from "node:assert/strict";
import {
  mkdirSync,
  mkdtempSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import {
  git,
  quickCoverage,
  quickPlaywrightArgs,
  selectFocusTests,
  selectQuickTests,
} from "../tools/e2e-quick.ts";

function repo(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "melslot-quick-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const run = (...args: string[]) =>
    git(root, ...args)
      .toString()
      .trim();
  const put = (path: string, contents = path) => {
    mkdirSync(join(root, dirname(path)), { recursive: true });
    writeFileSync(join(root, path), contents);
  };
  run("init", "-b", "main");
  run("config", "user.name", "e2e test");
  run("config", "user.email", "e2e@example.invalid");
  run("config", "core.hooksPath", "/dev/null");
  for (const row of quickCoverage)
    for (const path of [...row.changed, ...row.specs]) put(path);
  put("README.md");
  put(".gitignore", "ignored\n");
  run("add", ".");
  run("commit", "-m", "base");
  const base = run("rev-parse", "HEAD");
  run("update-ref", "refs/remotes/origin/main", base);
  run("checkout", "--detach");
  return { root, run, put, base };
}

await test("対応表の変更ファイルと試験が存在する", () => {
  for (const row of quickCoverage) {
    assert.ok(row.changed.length && row.specs.length);
    for (const path of [...row.changed, ...row.specs])
      assert.ok(statSync(path).isFile(), path);
  }
});

await test("共通祖先からコミット済み・ステージ済み・未ステージ・未追跡をまとめて選ぶ", (t) => {
  const { root, run, put, base } = repo(t);
  // origin/main 側だけにある変更は選ばない。
  run("checkout", "main");
  put("release.txt");
  run("add", "release.txt");
  run("commit", "-m", "upstream");
  run("update-ref", "refs/remotes/origin/main", run("rev-parse", "HEAD"));
  run("checkout", "--detach", base);
  put("src/bonus-result.ts", "committed");
  run("add", ".");
  run("commit", "-m", "local");
  put("src/styles/bonus-notice.css", "staged");
  run("add", ".");
  put("e2e/bonus-result.spec.ts", "unstaged");
  put("e2e/review (2)+.spec.ts");
  put("ignored");
  const decision = selectQuickTests(root);
  assert.deepEqual(decision, {
    base,
    mode: "quick-selected",
    localOnly: false,
    files: [
      "e2e/award-view.spec.ts",
      "e2e/bonus-order.spec.ts",
      "e2e/bonus-result.spec.ts",
      "e2e/point-gain.spec.ts",
      "e2e/review (2)+.spec.ts",
      "e2e/reward-motion.spec.ts",
      "e2e/rush.spec.ts",
    ],
  });
  assert.deepEqual(selectFocusTests(root), {
    ...decision,
    mode: "focus-selected",
  });
  put("test/unmapped.test.ts");
  assert.equal(selectQuickTests(root).mode, "quick-full");
  const focus = selectFocusTests(root);
  assert.deepEqual(focus, {
    base,
    mode: "focus-changed",
    localOnly: false,
    files: ["e2e/bonus-result.spec.ts", "e2e/review (2)+.spec.ts"],
  });
  assert.ok("files" in focus);
  const [focusProject, first, second] = quickPlaywrightArgs(
    focus,
    "both",
    root,
  );
  assert.equal(focusProject, "--project=chrome");
  assert.match(join(root, focus.files[0]), new RegExp(first.slice(1, -1)));
  const exact = new RegExp(second.slice(1, -1));
  assert.match(join(root, focus.files[1]), exact);
  assert.doesNotMatch(join(root, "e2e/nested", focus.files[1]), exact);
  assert.doesNotMatch(join(root, "e2e/review 22.spec.ts"), exact);
  const [project, ...patterns] = quickPlaywrightArgs(decision);
  assert.equal(project, "--project=chrome");
  const pattern = new RegExp(patterns[4].slice(1, -1));
  assert.ok(pattern.test("/repo/e2e/review (2)+.spec.ts"));
  for (const file of [
    "other-e2e/review (2)+.spec.ts",
    "e2e/Review (2)+.spec.ts",
    "e2e/review (2)+.spec.ts.bak",
    "e2e/review 22.spec.ts",
  ]) {
    assert.ok(!pattern.test("/repo/" + file), file);
  }
});

await test("確認済みの対応行だけから選ぶとローカル版で実行できる", (t) => {
  const first = [
    "e2e/bonus-result.spec.ts",
    "e2e/point-gain.spec.ts",
    "e2e/reward-motion.spec.ts",
    "e2e/rush.spec.ts",
  ];
  const second = ["e2e/award-view.spec.ts", "e2e/bonus-order.spec.ts"];
  const firstChange = "src/styles/bonus-result.css";
  const secondChange = "src/styles/bonus-order.css";
  for (const [paths, files] of [
    [[firstChange], first],
    [[secondChange], second],
    [
      [firstChange, secondChange],
      [...second, ...first],
    ],
  ]) {
    const { root, put, base } = repo(t);
    for (const path of paths) put(path, "changed");
    const decision = selectQuickTests(root);
    assert.deepEqual(decision, {
      base,
      mode: "quick-selected",
      files,
      localOnly: true,
    });
    assert.deepEqual(selectFocusTests(root), {
      ...decision,
      mode: "focus-selected",
    });
    const [project, ...patterns] = quickPlaywrightArgs(decision);
    assert.deepEqual(quickPlaywrightArgs(decision, "local"), [
      project,
      "--config=playwright.quick.config.ts",
      ...patterns,
    ]);
  }
});

await test("試験の直接変更が混ざると重複排除後も通常設定を使う", (t) => {
  const { root, put, base } = repo(t);
  put("src/styles/bonus-order.css", "changed");
  put("e2e/award-view.spec.ts", "changed");
  assert.deepEqual(selectQuickTests(root), {
    base,
    mode: "quick-selected",
    files: ["e2e/award-view.spec.ts", "e2e/bonus-order.spec.ts"],
    localOnly: false,
  });
  put("e2e/credits.spec.ts");
  put("e2e/added.spec.ts");
  assert.deepEqual(selectQuickTests(root), {
    base,
    mode: "quick-selected",
    files: [
      "e2e/added.spec.ts",
      "e2e/award-view.spec.ts",
      "e2e/bonus-order.spec.ts",
      "e2e/credits.spec.ts",
    ],
    localOnly: false,
  });
});

await test("確認済みと未確認の対応行が混ざると通常設定を使う", (t) => {
  const path = "src/unreviewed.ts";
  const spec = "e2e/unreviewed.spec.ts";
  quickCoverage.push({ changed: [path], specs: [spec] });
  t.after(() => {
    quickCoverage.pop();
  });
  const { root, put, base } = repo(t);
  put("src/styles/bonus-order.css", "changed");
  put(path, "changed");
  assert.deepEqual(selectQuickTests(root), {
    base,
    mode: "quick-selected",
    files: ["e2e/award-view.spec.ts", "e2e/bonus-order.spec.ts", spec],
    localOnly: false,
  });
});

await test("未登録の変更は選択候補があっても全件を優先する", (t) => {
  const { root, put, base } = repo(t);
  put("src/bonus-result.ts", "changed");
  put("e2e/fixtures.ts");
  const decision = selectQuickTests(root);
  assert.deepEqual(decision, {
    base,
    mode: "quick-full",
    reason: "未登録の変更",
    path: "e2e/fixtures.ts",
  });
  assert.deepEqual(quickPlaywrightArgs(decision), ["--project=chrome"]);
});

await test("差分なしと文書だけの差分を省略し、文書の削除は全件に戻す", (t) => {
  const { root, put, base } = repo(t);
  assert.deepEqual(selectQuickTests(root), {
    base,
    mode: "quick-skipped",
    reason: "差分なし",
  });
  assert.deepEqual(selectFocusTests(root), {
    base,
    mode: "focus-skipped",
    reason: "差分なし",
  });
  for (const path of [
    "README.md",
    "AGENTS.md",
    "docs/manual.md",
    "docs/nested/manual.md",
  ])
    put(path, "docs");
  assert.deepEqual(selectQuickTests(root), {
    base,
    mode: "quick-skipped",
    reason: "文書のみ変更",
  });
  assert.deepEqual(selectFocusTests(root), {
    base,
    mode: "focus-skipped",
    reason: "文書のみ変更",
  });
  rmSync(join(root, "README.md"));
  assert.deepEqual(selectQuickTests(root), {
    base,
    mode: "quick-full",
    reason: "削除またはファイル種別の変更",
    path: "README.md",
  });
  assert.deepEqual(selectFocusTests(root), {
    ...selectQuickTests(root),
    mode: "focus-full",
  });
});

await test("改名を削除と追加に分けて全件に戻す", (t) => {
  const { root, run, base } = repo(t);
  renameSync(join(root, "e2e/rush.spec.ts"), join(root, "e2e/renamed.spec.ts"));
  run("add", "-A");
  assert.deepEqual(selectQuickTests(root), {
    base,
    mode: "quick-full",
    reason: "削除またはファイル種別の変更",
    path: "e2e/rush.spec.ts",
  });
  assert.deepEqual(selectFocusTests(root), {
    ...selectQuickTests(root),
    mode: "focus-full",
  });
});

await test("競合を解消済みの変更と区別する", (t) => {
  const { root, run, put, base } = repo(t);
  const path = "src/bonus-result.ts";
  run("checkout", "main");
  put(path, "main\n");
  run("commit", "-am", "main");
  run("checkout", "--detach", base);
  put(path, "local\n");
  run("commit", "-am", "local");
  assert.throws(() => run("merge", "main"));
  assert.deepEqual(selectQuickTests(root), {
    base,
    mode: "quick-full",
    reason: "未解決の競合",
  });
  assert.deepEqual(selectFocusTests(root), {
    ...selectQuickTests(root),
    mode: "focus-full",
  });
});

await test("共通祖先がないか Git が使えない場合は全件に戻す", (t) => {
  const { root, run } = repo(t);
  run("update-ref", "-d", "refs/remotes/origin/main");
  for (const cwd of [root, join(root, "unavailable")]) {
    assert.deepEqual(selectQuickTests(cwd), {
      base: null,
      mode: "quick-full",
      reason: "origin/main と HEAD の共通祖先を取得できない",
    });
    assert.deepEqual(selectFocusTests(cwd), {
      ...selectQuickTests(cwd),
      mode: "focus-full",
    });
  }
});

await test("対応表にある試験がファイルとして存在しない場合は全件に戻す", (t) => {
  const { root, run, put } = repo(t);
  // 基準にも試験がないので、作業ツリーでの削除としては現れない。
  run("rm", "e2e/rush.spec.ts");
  run("commit", "-m", "no rush spec");
  const base = run("rev-parse", "HEAD");
  run("update-ref", "refs/remotes/origin/main", base);
  put("src/bonus-result.ts", "changed");
  assert.deepEqual(selectQuickTests(root), {
    base,
    mode: "quick-full",
    reason: "対応先の試験が見つからない",
    path: "e2e/rush.spec.ts",
  });
});

await test("未登録変更の前後に対象外の変更があれば全件に戻す", (t) => {
  for (const blocked of [
    "e2e/fixtures.ts",
    "e2e/nested/extra.spec.ts",
    "tools/e2e-lock.ts",
    "playwright.config.ts",
    "package-lock.json",
  ]) {
    for (const unmapped of ["src/new.ts", "test/new.test.ts"]) {
      const { root, run, put, base } = repo(t);
      put(blocked);
      put(unmapped);
      run("add", blocked, unmapped);
      put("e2e/bonus-result.spec.ts", "changed");
      assert.deepEqual(selectFocusTests(root), {
        base,
        mode: "focus-full",
        reason: "絞り込み対象外の変更",
        path: blocked,
      });
    }
  }
});

await test("未登録の実装変更だけでは対応表に試験があっても全件に戻す", (t) => {
  const { root, put, base } = repo(t);
  put("src/new.ts");
  put("src/styles/bonus-order.css", "changed");
  assert.deepEqual(selectFocusTests(root), {
    base,
    mode: "focus-full",
    reason: "変更した試験がない",
    path: "src/new.ts",
  });
});

await test("先に未登録変更が見つかっても対応表の候補全体を検査する", (t) => {
  const { root, run, put } = repo(t);
  run("rm", "e2e/rush.spec.ts");
  run("commit", "-m", "no rush spec");
  const base = run("rev-parse", "HEAD");
  run("update-ref", "refs/remotes/origin/main", base);
  put("src/aaa.ts");
  run("add", "src/aaa.ts");
  put("src/bonus-result.ts", "changed");
  put("e2e/added.spec.ts");
  assert.equal(selectQuickTests(root).mode, "quick-full");
  assert.deepEqual(selectFocusTests(root), {
    base,
    mode: "focus-full",
    reason: "対応先の試験が見つからない",
    path: "e2e/rush.spec.ts",
  });
});

await test("試験候補のシンボリックリンクは参照先が通常ファイルでも全件に戻す", (t) => {
  const { root, put, base } = repo(t);
  const path = "e2e/link.spec.ts";
  symlinkSync("rush.spec.ts", join(root, path));
  assert.equal(selectQuickTests(root).mode, "quick-selected");
  assert.deepEqual(selectFocusTests(root), {
    base,
    mode: "focus-full",
    reason: "対応先の試験が見つからない",
    path,
  });
  put("src/aaa.ts");
  assert.equal(selectFocusTests(root).mode, "focus-full");
});

await test("試験候補が空の対応行では全件に戻す", (t) => {
  const path = "src/no-tests.ts";
  quickCoverage.push({ changed: [path], specs: [] });
  t.after(() => {
    quickCoverage.pop();
  });
  const { root, put, base } = repo(t);
  put(path, "changed");
  const decision = selectFocusTests(root);
  assert.deepEqual(decision, {
    base,
    mode: "focus-full",
    reason: "試験候補が空",
  });
  assert.deepEqual(quickPlaywrightArgs(decision), ["--project=chrome"]);
});

await test("追跡ファイルの種別変更があれば全件に戻す", (t) => {
  const { root, put, base } = repo(t);
  const path = "src/bonus-result.ts";
  rmSync(join(root, path));
  symlinkSync("../README.md", join(root, path));
  put("e2e/added.spec.ts");
  assert.deepEqual(selectFocusTests(root), {
    base,
    mode: "focus-full",
    reason: "削除またはファイル種別の変更",
    path,
  });
});
