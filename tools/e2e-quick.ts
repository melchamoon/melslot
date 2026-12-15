import { execFileSync } from "node:child_process";
import { statSync } from "node:fs";
import { join } from "node:path";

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
];

type QuickChoice =
  | { mode: "quick-selected"; files: string[]; localOnly: boolean }
  | { mode: "quick-full" | "quick-skipped"; reason: string; path?: string };
type QuickDecision = QuickChoice & { base: string | null };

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
  const changes: { status: string; path: string }[] = [];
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
  changes: { status: string; path: string }[],
): QuickChoice {
  const removed = changes.find(
    ({ status }) => status === "D" || status === "T",
  );
  if (removed) {
    return {
      mode: "quick-full",
      reason: "削除またはファイル種別の変更",
      path: removed.path,
    };
  }

  const paths = new Set(
    changes.map(({ path }) => path).filter((path) => !isDoc(path)),
  );
  if (!paths.size) {
    return {
      mode: "quick-skipped",
      reason: changes.length ? "文書のみ変更" : "差分なし",
    };
  }

  const files = new Set<string>();
  let localOnly = true;
  for (const path of paths) {
    if (/^e2e\/[^/]+\.spec\.ts$/.test(path)) {
      localOnly = false;
      files.add(path);
      continue;
    }
    const rows = quickCoverage.filter(({ changed }) => changed.includes(path));
    if (rows.length === 0)
      return { mode: "quick-full", reason: "未登録の変更", path };
    for (const row of rows) {
      if (!row.localOnly) localOnly = false;
      for (const spec of row.specs) files.add(spec);
    }
  }
  if (!files.size) return { mode: "quick-full", reason: "試験候補が空" };
  for (const path of files) {
    if (!statSync(join(cwd, path), { throwIfNoEntry: false })?.isFile()) {
      return { mode: "quick-full", reason: "対応先の試験が見つからない", path };
    }
  }
  return { mode: "quick-selected", files: [...files].sort(), localOnly };
}

export function selectQuickTests(cwd: string): QuickDecision {
  let base: string;
  try {
    base = git(cwd, "merge-base", "origin/main", "HEAD").toString().trim();
    if (!/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(base))
      throw new Error("不正な SHA");
  } catch {
    return {
      base: null,
      mode: "quick-full",
      reason: "origin/main と HEAD の共通祖先を取得できない",
    };
  }

  try {
    if (git(cwd, "ls-files", "-u", "-z").length) {
      return { base, mode: "quick-full", reason: "未解決の競合" };
    }
    const changes = trackedChanges(
      git(cwd, "diff", "--name-status", "-z", "--no-renames", base, "--"),
    );
    for (const path of nulFields(
      git(cwd, "ls-files", "--others", "--exclude-standard", "-z"),
    )) {
      changes.push({ status: "A", path });
    }
    return { base, ...chooseTests(cwd, changes) };
  } catch {
    return {
      base,
      mode: "quick-full",
      reason: "Git 差分または対応先の試験を判定できない",
    };
  }
}

export function quickPlaywrightArgs(
  decision: QuickDecision,
  build: "local" | "both" = "both",
) {
  const chrome = "--project=chrome";
  if (decision.mode !== "quick-selected") return [chrome];
  return [
    chrome,
    ...(build === "local" ? ["--config=playwright.quick.config.ts"] : []),
    ...decision.files.map((file) => {
      const pattern = file
        .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
        .replace(
          /[\r\n\u2028\u2029]/g,
          (character) =>
            "\\u" + character.charCodeAt(0).toString(16).padStart(4, "0"),
        );
      // Playwright は /.../ 形式を使わない引数に大文字小文字を無視するフラグを付ける。
      return "//" + pattern + "$/";
    }),
  ];
}
