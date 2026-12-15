import type { FullConfig, Reporter, Suite } from "@playwright/test/reporter";
import { writeFileSync } from "node:fs";
import { relative } from "node:path";

export default class FlakyReporter implements Reporter {
  private suite?: Suite;

  onBegin(_config: FullConfig, suite: Suite) {
    this.suite = suite;
  }

  onEnd() {
    const path = process.env.FLAKY_REPORT_PATH;
    if (!path || !this.suite) return;

    const tests = this.suite
      .allTests()
      .filter((test) => test.outcome() === "flaky")
      .map((test) => ({
        title: `${relative(process.cwd(), test.location.file)}: ${test.titlePath().slice(3).join(" › ")}`,
        job: process.env.FLAKY_JOB,
        line: test.location.line,
      }));
    if (tests.length) writeFileSync(path, JSON.stringify(tests));
  }
}
