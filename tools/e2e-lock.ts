import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, readFileSync, renameSync, rmSync, statSync } from "node:fs";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// 複数の作業場所から同時にブラウザテストを流すと、ビルドとブラウザが CPU を奪い合い、
// 実時間に依存する試験が落ちる。worktree が共有する git ディレクトリにロックを置き、
// マシン全体で1本ずつ実行する。持ち主のプロセスが終わっていればロックを取り直す。
interface Owner {
  pid: number;
  child?: number;
  cwd: string;
  started: string;
}

function lockPath() {
  try {
    const common = execFileSync(
      "git",
      ["rev-parse", "--path-format=absolute", "--git-common-dir"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    ).trim();
    return join(common, "melslot-e2e.lock");
  } catch {
    return join(tmpdir(), "melslot-e2e.lock");
  }
}

const lock = lockPath();
const me: Owner = {
  pid: process.pid,
  cwd: process.cwd(),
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
  writeFileSync(ownerFile, JSON.stringify(owner));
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
  writeOwner(me);
  return true;
}

function release() {
  if (readOwner()?.pid === process.pid)
    rmSync(lock, { recursive: true, force: true });
}

const waitStarted = Date.now();
let reported = 0;
while (!tryAcquire()) {
  const minutes = Math.floor((Date.now() - waitStarted) / 60_000);
  if (reported === 0 || minutes > reported) {
    const owner = readOwner();
    const holder = owner
      ? owner.cwd + "（" + owner.started + " 開始）"
      : "不明";
    console.error("e2e: 他のブラウザテストの終了を待っています: " + holder);
    reported = Math.max(minutes, 1);
  }
  await new Promise((resolve) => setTimeout(resolve, 2_000));
}
if (reported) {
  const seconds = Math.round((Date.now() - waitStarted) / 1000);
  console.error("e2e: " + seconds + " 秒待って開始します");
}

const playwright = join("node_modules", ".bin", "playwright");
const child = spawn(playwright, ["test", ...process.argv.slice(2)], {
  stdio: "inherit",
});
writeOwner({ ...me, child: child.pid });
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const)
  process.on(signal, () => child.kill(signal));
child.on("error", (error) => {
  release();
  console.error(error);
  process.exit(1);
});
child.on("exit", (status, signal) => {
  release();
  process.exit(status ?? (signal ? 1 : 0));
});
