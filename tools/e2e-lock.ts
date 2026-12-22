import { githubActions } from "./test-policy.ts";
import { spawn } from "node:child_process";
import {
  appendFileSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { git } from "./e2e-quick.ts";
import { interruptSignals, runE2e } from "./e2e-run.ts";
import type { E2eResult } from "./e2e-run.ts";

// 複数の作業場所から同時にブラウザテストを流すと、ビルドとブラウザが CPU を奪い合い、
// 実時間に依存する試験が落ちる。worktree が共有する git ディレクトリにロックを置き、
// マシン全体で1本ずつ実行する。持ち主のプロセスが終わっていればロックを取り直す。
interface Owner {
  pid: number;
  child?: number;
  cwd: string;
  started: string;
}

function commonGitDir() {
  try {
    return git(cwd, "rev-parse", "--path-format=absolute", "--git-common-dir")
      .toString()
      .replace(/\n$/, "");
  } catch {
    return undefined;
  }
}

const cwd = process.cwd();
const common = commonGitDir();
const lock = join(common || tmpdir(), "melslot-e2e.lock");
const me: Owner = {
  pid: process.pid,
  cwd,
  started: new Date().toISOString(),
};
const ownerFile = join(lock, "owner.json");

function code(error: unknown) {
  return error instanceof Error && "code" in error ? error.code : undefined;
}

function alive(pid: number | undefined) {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return code(error) === "EPERM";
  }
}

function readOwner(): Owner | undefined {
  try {
    const owner: unknown = JSON.parse(readFileSync(ownerFile, "utf8"));
    if (
      typeof owner === "object" &&
      owner !== null &&
      "pid" in owner &&
      typeof owner.pid === "number" &&
      "cwd" in owner &&
      typeof owner.cwd === "string" &&
      "started" in owner &&
      typeof owner.started === "string"
    ) {
      const child =
        "child" in owner && typeof owner.child === "number"
          ? owner.child
          : undefined;
      return { pid: owner.pid, child, cwd: owner.cwd, started: owner.started };
    }
  } catch {
    // 書きかけや壊れたファイルは持ち主なしとして扱う。
  }
  return undefined;
}

function writeOwner(owner: Owner) {
  const pending = join(lock, "owner.tmp");
  writeFileSync(pending, JSON.stringify(owner));
  renameSync(pending, ownerFile);
}

// 作成直後で持ち主をまだ書いていないロックは、しばらく生きているものとして扱う。
function stale(owner: Owner | undefined) {
  if (owner) return !alive(owner.pid) && !alive(owner.child);
  try {
    return Date.now() - statSync(lock).mtimeMs > 30_000;
  } catch {
    return false;
  }
}

function tryAcquire() {
  try {
    mkdirSync(lock);
  } catch (error) {
    if (code(error) !== "EEXIST") throw error;
    if (!stale(readOwner())) return false;
    // 名前を変えてから消し、同時に気づいた他の待機者と取り合わない。
    const trash = lock + ".stale-" + process.pid;
    try {
      renameSync(lock, trash);
    } catch {
      return false;
    }
    rmSync(trash, { recursive: true, force: true });
    return tryAcquire();
  }
  try {
    writeOwner(me);
  } catch (error) {
    rmSync(lock, { recursive: true, force: true });
    throw error;
  }
  return true;
}

function release() {
  if (readOwner()?.pid === process.pid)
    rmSync(lock, { recursive: true, force: true });
}

async function acquire(waitStarted: number) {
  let reported = -1;
  while (!tryAcquire()) {
    const minutes = Math.floor((performance.now() - waitStarted) / 60_000);
    if (minutes > reported) {
      const owner = readOwner();
      const holder = owner
        ? owner.cwd + "（" + owner.started + " 開始）"
        : "不明";
      console.error("e2e: 他のブラウザテストの終了を待っています: " + holder);
      reported = minutes;
    }
    await new Promise((resolve) => setTimeout(resolve, 2_000));
  }
  if (reported >= 0) {
    const seconds = Math.round((performance.now() - waitStarted) / 1000);
    console.error("e2e: " + seconds + " 秒待って開始します");
  }
  return release;
}

async function launch(args: string[], specs?: string[]): Promise<E2eResult> {
  const playwright = join("node_modules", ".bin", "playwright");
  const child = spawn(playwright, ["test", ...args], {
    stdio: "inherit",
    env: specs
      ? { ...process.env, MELSLOT_E2E_SPECS: JSON.stringify(specs) }
      : process.env,
  });
  const completed = new Promise<E2eResult>((resolve) => {
    child.on("error", (error) => console.error(error));
    child.once("close", (status, signal) =>
      resolve({
        exitCode: status !== null && status >= 0 ? status : 1,
        signal,
      }),
    );
  });
  const forward = (signal: NodeJS.Signals) => {
    child.kill(signal);
  };
  for (const signal of interruptSignals) process.on(signal, forward);
  try {
    try {
      writeOwner({ ...me, child: child.pid });
    } catch (error) {
      child.kill("SIGTERM");
      await completed;
      throw error;
    }
    return await completed;
  } finally {
    for (const signal of interruptSignals) process.off(signal, forward);
  }
}

process.exitCode = await runE2e(process.argv.slice(2), {
  cwd,
  ci: githubActions,
  now: () => performance.now(),
  acquire,
  launch,
  head: () => {
    try {
      return git(cwd, "rev-parse", "HEAD").toString().trim();
    } catch {
      return null;
    }
  },
  append: (line) => {
    if (!common) throw new Error("共通 Git ディレクトリが不明");
    appendFileSync(join(common, "melslot-e2e.jsonl"), line);
  },
  log: (message) => console.error(message),
});
