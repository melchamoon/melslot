import { test } from "node:test";
import assert from "node:assert/strict";
import { inspect } from "../tools/check-lines.ts";
await test("改行の有無や CRLF で行数の判定を変えない", () => {
  assert.deepEqual(inspect(""), []);
  for (const ending of ["", "\n", "\r\n"]) {
    const inspectLines = (count: number) =>
      inspect(Array(count).fill("//").join("\r\n") + ending);
    assert.deepEqual(inspectLines(600), []);
    assert.equal(inspectLines(601)[0].level, "warning");
    assert.equal(inspectLines(1000)[0].level, "warning");
    assert.equal(inspectLines(1001)[0].level, "error");
  }
});
await test("タブ幅4とUnicodeコードポイントで160文字まで許可し、全超過行の位置を報告する", () => {
  const line = "1\t" + "あ🥁".repeat(78);
  assert.deepEqual(inspect(line), []);
  const issues = inspect(["", line + "x", line, line + "y"].join("\n"));
  assert.deepEqual(
    issues.map((issue) => [issue.line, issue.level]),
    [
      [2, "error"],
      [4, "error"],
    ],
  );
  assert.match(issues[0].message, /161 characters/);
});
