import { execFile } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
} from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { promisify } from "node:util";

// Download the failure records of CI runs and group the tests by symptom.
// See docs/testing.md.
interface Job {
  id: number;
  name: string;
  status: string;
  conclusion: string | null;
  started_at: string;
  steps: { name: string; conclusion: string | null }[];
}
interface Artifact {
  name: string;
  created_at: string;
  expired: boolean;
}
interface Run {
  id: string;
  sha: string;
  done: boolean;
  failed: boolean;
  jobs: Job[];
}
interface Attempt {
  test: string;
  retry: number;
  errors: string[];
}
interface Failure {
  test: string;
  job: string;
  symptom: string;
  recovered: boolean;
  dir: string;
}

const args = process.argv.slice(2);
const ids = args.filter((arg) => arg !== "--wait");
if (!ids.length || ids.some((id) => !/^\d+$/.test(id)))
  throw Error("usage: node tools/ci-failures.ts [--wait] <run ID>...");

const exec = promisify(execFile);
async function gh(...command: string[]) {
  const options = { maxBuffer: 64 * 1024 * 1024 };
  return (await exec("gh", command, options)).stdout;
}
const api = (path: string) =>
  gh("api", `repos/{owner}/{repo}/actions/runs/${path}`);

// Jobs of the matrix are listed only after the first job has finished, so the
// jobs alone cannot tell whether the run is over.
async function load(id: string): Promise<Run> {
  const run: { status: string; conclusion: string | null; head_sha: string } =
    JSON.parse(await api(id));
  const { jobs }: { jobs: Job[] } = JSON.parse(
    await api(`${id}/jobs?per_page=100`),
  );
  const done = run.status === "completed";
  const failed = jobs.some(broken) || (done && run.conclusion !== "success");
  return { id, sha: run.head_sha, done, failed, jobs };
}

const passed = ({ conclusion }: { conclusion: string | null }) =>
  ["success", "skipped"].includes(conclusion ?? "");
function broken(job: Job) {
  return job.status === "completed" && !passed(job);
}

// After a partial rerun every job reports the new attempt, but the artifacts of
// the jobs that were not run again keep the number of the old one.
function artifactOf(job: Job, kind: string, artifacts: Artifact[]) {
  const shard = "-" + job.name.replace(" ", "-");
  return artifacts.find(
    ({ name, created_at, expired }) =>
      !expired &&
      name.startsWith(kind) &&
      name.endsWith(shard) &&
      Date.parse(created_at) >= Date.parse(job.started_at),
  )?.name;
}

function symptomOf(dir: string, { errors }: Attempt) {
  const path = join(dir, "diagnostics.json");
  if (existsSync(path)) {
    const {
      pages = [],
    }: { pages?: { sinceBeat?: number; closed?: number }[] } = JSON.parse(
      readFileSync(path, "utf8"),
    );
    // The page beats every second. If it stopped, what the test was waiting
    // for says nothing about the cause.
    if (
      pages.some(
        ({ sinceBeat = 0, closed }) =>
          closed === undefined && sinceBeat > 10_000,
      )
    )
      return "ページが応答しない";
  }
  const error =
    errors.find((text) => !/^Test timeout of \d+ms exceeded\.$/.test(text)) ??
    errors[0] ??
    "エラーの記録なし";
  const [first, ...rest] = error.split("\n");
  const target = rest.find((line) =>
    /^\s*(Locator:|- waiting for )/.test(line),
  );
  return [first, target?.replace(/^\s*(Locator:\s*|- )/, "")]
    .filter(Boolean)
    .join(" / ");
}

async function failuresOf(run: Run, job: Job, artifacts: Artifact[]) {
  const artifact = artifactOf(job, "failure-diagnostics-", artifacts);
  if (!artifact) return [];
  const dir = join("tmp/diagnostics", run.id, artifact);
  if (!existsSync(dir)) {
    const part = dir + ".part";
    rmSync(part, { recursive: true, force: true });
    mkdirSync(part, { recursive: true });
    await gh("run", "download", run.id, "--name", artifact, "--dir", part);
    renameSync(part, dir);
  }
  // Names end in -retry0 and -retry1, so the last attempt of a test wins.
  const last = new Map<string, Failure>();
  for (const name of readdirSync(dir).toSorted()) {
    const record = join(dir, name, "attempt.json");
    if (!existsSync(record)) continue;
    const attempt: Attempt = JSON.parse(readFileSync(record, "utf8"));
    last.set(attempt.test, {
      test: attempt.test,
      job: job.name,
      symptom: symptomOf(join(dir, name), attempt),
      recovered: !broken(job) || attempt.retry === 0,
      dir: join(dir, name),
    });
  }
  return [...last.values()];
}

async function report(run: Run) {
  const { artifacts }: { artifacts: Artifact[] } = JSON.parse(
    await api(`${run.id}/artifacts?per_page=100`),
  );
  const finished = run.jobs.filter(({ status }) => status === "completed");
  const failures = (
    await Promise.all(finished.map((job) => failuresOf(run, job, artifacts)))
  ).flat();
  const bad = finished.filter(broken);
  console.log(
    `\n# ${run.id} ${run.sha.slice(0, 7)} ${run.done ? "完了" : "実行中"}${run.failed ? "（失敗あり）" : ""}：` +
      `ジョブ ${finished.length}/${run.jobs.length} 終了、${bad.length} 失敗`,
  );

  for (const recovered of [false, true]) {
    const groups = new Map<string, Failure[]>();
    for (const failure of failures.filter((f) => f.recovered === recovered))
      groups.set(failure.symptom, [
        ...(groups.get(failure.symptom) ?? []),
        failure,
      ]);
    for (const [symptom, list] of [...groups].toSorted(
      ([, a], [, b]) => b.length - a.length,
    )) {
      const result = recovered ? "再試行で成功" : "失敗";
      console.log(`\n## ${result} ${list.length}件：${symptom}`);
      for (const { test, job } of list) console.log(`- [${job}] ${test}`);
      console.log(`記録の例：${list[0].dir}`);
    }
  }
  // Checks, builds and jobs that ran out of time leave no record of a test.
  const silent = bad.filter(
    ({ name }) => !failures.some((f) => f.job === name && !f.recovered),
  );
  if (silent.length) console.log("\n## 試験の記録がない失敗");
  // The log of a cancelled job has no failed step to show.
  for (const { id, name, conclusion, steps } of silent) {
    const step = steps.find((each) => !passed(each))?.name.split("\n")[0];
    console.log(
      `- [${name}] ${conclusion}「${step ?? "不明"}」：gh run view --job ${id}` +
        (conclusion === "failure" ? " --log-failed" : ""),
    );
  }
  // The check job retries whole commands and keeps no record of the tests.
  for (const job of finished)
    if (job.name.startsWith("check ") && artifactOf(job, "flaky-", artifacts))
      console.log(
        `\n## 再試行で成功：[${job.name}] ` +
          `gh run view --job ${job.id} --log | grep -B40 "Retrying "`,
      );
}

let runs = await Promise.all(ids.map(load));
if (args.includes("--wait")) {
  const announced = new Set<number>();
  let misses = 0;
  while (runs.some(({ done }) => !done)) {
    for (const { id, name } of runs.flatMap(({ jobs }) => jobs.filter(broken)))
      if (!announced.has(id)) {
        announced.add(id);
        console.log(`${name} が失敗`);
      }
    await sleep(30_000);
    try {
      runs = await Promise.all(ids.map(load));
      misses = 0;
    } catch (error) {
      // Ride out a short outage or rate limit of the API.
      if (++misses >= 10) throw error;
    }
  }
}
for (const run of runs) await report(run);
if (runs.some(({ failed }) => failed)) process.exitCode = 1;
else if (runs.some(({ done }) => !done)) process.exitCode = 2;
