import { fullTestError, localSpecs } from "./test-policy.ts";
import {
  quickPlaywrightArgs,
  selectFocusTests,
  selectQuickTests,
} from "./e2e-quick.ts";

export const interruptSignals = ["SIGINT", "SIGTERM", "SIGHUP"] as const;

export interface E2eResult {
  exitCode: number;
  signal: NodeJS.Signals | null;
}

interface E2eRecord extends E2eResult {
  startedAt: string;
  head: string | null;
  mode:
    | "custom"
    | ReturnType<typeof selectQuickTests>["mode"]
    | ReturnType<typeof selectFocusTests>["mode"];
  selectedFiles: number | null;
  reason: string | null;
  waitMs: number;
  runMs: number;
  totalMs: number;
}

interface E2eRunner {
  cwd: string;
  ci: boolean;
  now: () => number;
  acquire: (waitStarted: number) => Promise<() => void>;
  launch: (args: string[], specs?: string[]) => Promise<E2eResult>;
  head: () => string | null;
  append: (line: string) => void;
  log: (message: string) => void;
}

export async function runE2e(
  args: string[],
  runner: E2eRunner,
): Promise<number> {
  const quick = args.includes("--quick");
  const focus = args.includes("--focus");
  const command = focus ? "e2e:focus" : "e2e:quick";
  if ((quick || focus) && args.length !== 1) {
    runner.log(
      focus
        ? "e2e:focus: --focus は他の引数と併用できません。重複指定もできません。"
        : "e2e: --quick は他の引数と併用できません。手動指定には npm run e2e を使ってください。",
    );
    return 1;
  }

  if (focus && runner.ci) {
    runner.log("e2e:focus: --focus はローカル開発専用です。");
    return 1;
  }

  let specs: string[] | undefined;
  if (!runner.ci && !quick && !focus) {
    const files = args.filter((arg) =>
      /^(?:\.\/)?e2e\/[^/]+\.spec\.ts$/.test(arg),
    );
    specs = localSpecs(runner.cwd, files) ?? undefined;
    if (!specs || args.some((arg) => /^(-c|--config)/.test(arg))) {
      runner.log(
        fullTestError +
          " ブラウザ試験は npm run e2e -- e2e/<対象>.spec.ts を使ってください。",
      );
      return 1;
    }
  }

  const startedAt = new Date().toISOString();
  const waitStarted = runner.now();
  const release = await runner.acquire(waitStarted);
  const acquired = runner.now();
  let mode: E2eRecord["mode"] = "custom";
  let selectedFiles: number | null = specs?.length ?? null;
  let reason: string | null = null;
  let head: string | null = null;
  let runStarted: number | undefined;
  let result: E2eResult = { exitCode: 1, signal: null };
  try {
    if (!runner.ci) head = runner.head();
    if (quick || focus) {
      const decision = focus
        ? selectFocusTests(runner.cwd)
        : selectQuickTests(runner.cwd);
      mode = decision.mode;
      runner.log(
        command + ": 差分基準 " + (decision.base?.slice(0, 12) ?? "不明"),
      );
      if ("files" in decision) {
        if (!runner.ci) {
          specs = localSpecs(runner.cwd, decision.files) ?? undefined;
          if (!specs) {
            reason = "対象が全件または不正";
            runner.log(command + ": " + reason + "。" + fullTestError);
            return 1;
          }
        }
        selectedFiles = decision.files.length;
        runner.log(
          command +
            ": 選択した試験 " +
            decision.files.map((file) => JSON.stringify(file)).join(", "),
        );
        if (decision.mode === "focus-changed") {
          runner.log(
            "e2e:focus: 変更した試験の全ケースを実行します。対応表にある未編集の試験は対象外です。",
          );
        }
        if (focus) {
          runner.log(
            "e2e:focus: 全件の結果は push 後に CI で確認してください。",
          );
        }
      } else {
        reason = decision.reason;
        const detail =
          reason + (decision.path ? " " + JSON.stringify(decision.path) : "");
        if (
          decision.mode === "quick-skipped" ||
          decision.mode === "focus-skipped"
        ) {
          if (quick) selectedFiles = 0;
          runner.log(command + ": 実行を省略します（" + detail + "）");
          result = { exitCode: 0, signal: null };
          return result.exitCode;
        }
        if (!runner.ci) {
          runner.log(
            command + ": 絞り込めません（" + detail + "）。" + fullTestError,
          );
          return 1;
        }
        runner.log(command + ": Chrome 全件を実行します（" + detail + "）");
      }
      const localOnly = !runner.ci && "files" in decision && decision.localOnly;
      runner.log(
        command +
          ": ビルド範囲 " +
          (localOnly ? "ローカル版のみ" : "ローカル版・本番版・単体 HTML"),
      );
      args = quickPlaywrightArgs(
        decision,
        localOnly ? "local" : "both",
        focus ? runner.cwd : undefined,
      );
    }
    runStarted = runner.now();
    result = await runner.launch(args, specs);
    return result.exitCode;
  } catch (error) {
    runner.log("e2e: " + String(error));
    return result.exitCode;
  } finally {
    try {
      if (!runner.ci) {
        const ended = runner.now();
        recordResult(runner, {
          startedAt,
          head,
          mode,
          selectedFiles,
          reason,
          waitMs: Math.round(acquired - waitStarted),
          runMs: runStarted === undefined ? 0 : Math.round(ended - runStarted),
          totalMs: Math.round(ended - waitStarted),
          ...result,
        });
      }
    } finally {
      release();
    }
  }
}

function recordResult(runner: E2eRunner, record: E2eRecord) {
  const seconds = (ms: number) => (ms / 1000).toFixed(3) + " 秒";
  const outcome =
    record.mode === "quick-skipped" || record.mode === "focus-skipped"
      ? "省略"
      : (record.signal ?? "終了コード " + record.exitCode);
  runner.log(
    `e2e: ${outcome}、ロック待ち ${seconds(record.waitMs)}、実行 ${seconds(record.runMs)}、合計 ${seconds(record.totalMs)}`,
  );
  try {
    runner.append(JSON.stringify(record) + "\n");
  } catch {
    runner.log(
      "e2e: 計測結果を共通 Git ディレクトリの melslot-e2e.jsonl に保存できませんでした",
    );
  }
}
