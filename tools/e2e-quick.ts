import { execFileSync } from "node:child_process";
import { lstatSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const specPath = (name: string) => `e2e/${name}.spec.ts`;

export const quickCoverage: {
  changed: string[];
  specs: string[];
  localOnly?: true;
}[] = [
  // 試験を追加するときは、ローカル版だけで動くことを再確認する。
  {
    changed: ["src/bonus-result.ts", "src/styles/bonus-result.css"],
    specs: ["bonus-result", "point-gain", "reward-motion", "rush"].map(
      specPath,
    ),
    localOnly: true,
  },
  {
    changed: ["src/styles/bonus-order.css", "src/styles/bonus-notice.css"],
    specs: ["bonus-order", "award-view"].map(specPath),
    localOnly: true,
  },
  {
    changed: ["src/left-first.ts", "src/styles/left-first.css"],
    specs: [specPath("left-first")],
    localOnly: true,
  },
];

type Change = { status: string; path: string };
type Selection =
  | { kind: "selected" | "changed"; files: string[]; localOnly: boolean }
  | { kind: "full" | "skipped"; reason: string; path?: string };

export function git(cwd: string, ...args: string[]) {
  return execFileSync("git", args, {
    cwd,
    stdio: ["ignore", "pipe", "ignore"],
  });
}

function nulFields(bytes: Buffer) {
  if (bytes.length === 0) return [];
  const fields = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true })
    .decode(bytes)
    .split("\0");
  if (fields.pop() !== "" || fields.includes("")) {
    throw new Error("Git の NUL 区切り出力が不正です");
  }
  return fields;
}

function trackedChanges(bytes: Buffer) {
  const fields = nulFields(bytes);
  if (fields.length % 2 !== 0) throw new Error("Git の差分出力が不正です");
  const changes: Change[] = [];
  for (let i = 0; i < fields.length; i += 2) {
    const [status, path] = [fields[i], fields[i + 1]];
    if (!/^[ADMT]$/.test(status)) throw new Error("未知の Git 差分種別です");
    changes.push({ status, path });
  }
  return changes;
}

function isDoc(path: string) {
  return (
    path === "README.md" || path === "AGENTS.md" || /^docs\/.*\.md$/s.test(path)
  );
}

function chooseTests(
  cwd: string,
  changes: Change[],
  focus: boolean,
): Selection {
  const removed = changes.find(
    ({ status }) => status === "D" || status === "T",
  );
  if (removed) {
    return {
      kind: "full",
      reason: "削除またはファイル種別の変更",
      path: removed.path,
    };
  }

  const paths = new Set(
    changes.map(({ path }) => path).filter((path) => !isDoc(path)),
  );
  if (!paths.size) {
    return {
      kind: "skipped",
      reason: changes.length ? "文書のみ変更" : "差分なし",
    };
  }

  const changedSpecs = new Set<string>();
  const files = new Set<string>();
  let localOnly = true;
  let unmapped: string | undefined;
  for (const path of paths) {
    if (/^e2e\/[^/]+\.spec\.ts$/.test(path)) {
      localOnly = false;
      changedSpecs.add(path);
      files.add(path);
      continue;
    }
    const rows = quickCoverage.filter(({ changed }) => changed.includes(path));
    if (!rows.length) {
      if (!focus) return { kind: "full", reason: "未登録の変更", path };
      unmapped ??= path;
    }
    for (const row of rows) {
      if (!row.localOnly) localOnly = false;
      for (const spec of row.specs) files.add(spec);
    }
  }

  // focus では、直接実行しない対応先も含めてすべて検査する。
  const stat = focus ? lstatSync : statSync;
  for (const path of files) {
    if (!stat(join(cwd, path), { throwIfNoEntry: false })?.isFile()) {
      return { kind: "full", reason: "対応先の試験が見つからない", path };
    }
  }

  if (unmapped !== undefined) {
    const outside = [...paths].find(
      (path) => !changedSpecs.has(path) && !/^(src|test)\//.test(path),
    );
    if (outside !== undefined) {
      return { kind: "full", reason: "絞り込み対象外の変更", path: outside };
    }
    if (!changedSpecs.size) {
      return { kind: "full", reason: "変更した試験がない", path: unmapped };
    }
    return {
      kind: "changed",
      files: [...changedSpecs].sort(),
      localOnly: false,
    };
  }

  if (!files.size) return { kind: "full", reason: "試験候補が空" };
  return { kind: "selected", files: [...files].sort(), localOnly };
}

function readChanges(
  cwd: string,
):
  | { base: string; changes: Change[] }
  | { base: string | null; reason: string } {
  let base: string;
  try {
    base = git(cwd, "merge-base", "origin/main", "HEAD").toString().trim();
    if (!/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(base))
      throw new Error("不正な SHA");
  } catch {
    return {
      base: null,
      reason: "origin/main と HEAD の共通祖先を取得できない",
    };
  }

  try {
    if (git(cwd, "ls-files", "-u", "-z").length) {
      return { base, reason: "未解決の競合" };
    }
    const changes = trackedChanges(
      git(cwd, "diff", "--name-status", "-z", "--no-renames", base, "--"),
    );
    for (const path of nulFields(
      git(cwd, "ls-files", "--others", "--exclude-standard", "-z"),
    )) {
      changes.push({ status: "A", path });
    }
    return { base, changes };
  } catch {
    return {
      base,
      reason: "Git 差分または対応先の試験を判定できない",
    };
  }
}

function selectTests(
  cwd: string,
  focus: boolean,
): Selection & { base: string | null } {
  const diff = readChanges(cwd);
  const { base } = diff;
  if ("reason" in diff) return { base, kind: "full", reason: diff.reason };
  try {
    return { base, ...chooseTests(cwd, diff.changes, focus) };
  } catch {
    return {
      base,
      kind: "full",
      reason: "Git 差分または対応先の試験を判定できない",
    };
  }
}

export function selectQuickTests(cwd: string) {
  const { kind, ...decision } = selectTests(cwd, false);
  if ("files" in decision)
    return { mode: "quick-selected" as const, ...decision };
  const mode = `quick-${kind === "skipped" ? "skipped" : "full"}` as const;
  return { mode, ...decision };
}

export function selectFocusTests(cwd: string) {
  const { kind, ...decision } = selectTests(cwd, true);
  if ("files" in decision) {
    const mode =
      `focus-${kind === "changed" ? "changed" : "selected"}` as const;
    return { mode, ...decision };
  }
  const mode = `focus-${kind === "skipped" ? "skipped" : "full"}` as const;
  return { mode, ...decision };
}

export function quickPlaywrightArgs(
  decision:
    ReturnType<typeof selectQuickTests> | ReturnType<typeof selectFocusTests>,
  build: "local" | "both" = "both",
  root?: string,
) {
  const chrome = "--project=chrome";
  if (!("files" in decision) || !decision.files.length) return [chrome];
  return [
    chrome,
    ...(build === "local" ? ["--config=playwright.quick.config.ts"] : []),
    ...decision.files.map((file) => {
      const path = root === undefined ? file : resolve(root, file);
      const pattern = path
        .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
        .replace(
          /[\r\n\u2028\u2029]/g,
          (character) =>
            "\\u" + character.charCodeAt(0).toString(16).padStart(4, "0"),
        );
      // Playwright は /.../ 形式を使わない引数に大文字小文字を無視するフラグを付ける。
      return (root === undefined ? "//" : "/^") + pattern + "$/";
    }),
  ];
}
