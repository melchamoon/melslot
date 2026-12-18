import type {
  FullConfig,
  Reporter,
  Suite,
  TestCase,
  TestResult,
  TestStep,
} from "@playwright/test/reporter";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { attemptName } from "../e2e/diagnostics.ts";

const ansi = new RegExp(String.fromCharCode(27) + "\\[[0-9;]*m", "g");

function plain(text = "", lines = 12) {
  return text.replace(ansi, "").split("\n").slice(0, lines).join("\n");
}

function attempt(test: TestCase, result: TestResult) {
  return attemptName({
    project: test.parent.project()?.name ?? "",
    titlePath: test.titlePath().slice(2),
    retry: result.retry,
  });
}

export default class FlakyReporter implements Reporter {
  private suite?: Suite;
  private history: {
    title: string;
    worker: number;
    start: number;
    end?: number;
  }[] = [];
  private running = new Map<number, (typeof this.history)[number]>();
  private started = Date.now();

  onBegin(_config: FullConfig, suite: Suite) {
    this.suite = suite;
  }

  private title(test: TestCase) {
    return `${relative(process.cwd(), test.location.file)}: ${test.titlePath().slice(3).join(" › ")}`;
  }

  onTestBegin(test: TestCase, result: TestResult) {
    const entry = {
      title: this.title(test),
      worker: result.workerIndex,
      start: Date.now(),
    };
    this.history.push(entry);
    this.running.set(result.workerIndex, entry);
  }

  // Store each failed attempt next to what the fixture recorded in the page,
  // with the tests the other workers were running at the time.
  onTestEnd(test: TestCase, result: TestResult) {
    const own = this.running.get(result.workerIndex);
    if (own) own.end = Date.now();
    this.running.delete(result.workerIndex);
    const dir = process.env.E2E_DIAGNOSTICS_DIR;
    if (!dir || result.status === test.expectedStatus) return;
    const now = Date.now();
    const steps: { title: string; at: number; ms: number; error?: string }[] =
      [];
    const walk = (list: TestStep[], depth: number) => {
      for (const step of list) {
        if (steps.length >= 200) return;
        steps.push({
          title: "  ".repeat(depth) + step.title,
          at: step.startTime.getTime() - result.startTime.getTime(),
          ms: step.duration,
          error: step.error && plain(step.error.message, 3),
        });
        if (depth < 2) walk(step.steps, depth + 1);
      }
    };
    walk(result.steps, 0);
    const target = join(dir, attempt(test, result));
    mkdirSync(target, { recursive: true });
    writeFileSync(
      join(target, "attempt.json"),
      JSON.stringify(
        {
          test: this.title(test),
          job: process.env.FLAKY_JOB,
          retry: result.retry,
          status: result.status,
          worker: result.workerIndex,
          duration: result.duration,
          sinceRunStart: result.startTime.getTime() - this.started,
          errors: result.errors.map((error) =>
            plain(error.message ?? error.value, 40),
          ),
          // Other attempts that overlapped this one, in ms from its start.
          alongside: this.history
            .filter(
              (entry) =>
                entry !== own &&
                entry.start < now &&
                (entry.end ?? now) > result.startTime.getTime(),
            )
            .map(({ title, worker, start, end }) => ({
              title,
              worker,
              from: start - result.startTime.getTime(),
              to: (end ?? now) - result.startTime.getTime(),
              running: end === undefined,
            })),
          steps,
        },
        null,
        2,
      ),
    );
  }

  onEnd() {
    const path = process.env.FLAKY_REPORT_PATH;
    if (!path || !this.suite) return;

    const tests = this.suite
      .allTests()
      .filter((test) => test.outcome() === "flaky")
      .map((test) => {
        const first = test.results.find((result) => result.status !== "passed");
        return {
          title: this.title(test),
          job: process.env.FLAKY_JOB,
          line: test.location.line,
          error:
            first &&
            plain(first.errors.map((error) => error.message).join("\n"), 12),
          diagnostics: first && attempt(test, first),
        };
      });
    if (tests.length) writeFileSync(path, JSON.stringify(tests));
  }
}
