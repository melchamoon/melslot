import { execFileSync } from "node:child_process";
import { readFile, stat } from "node:fs/promises";
import { extname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

// PixelRefiner と同じ数え方。空行・コメントも保守対象に含める。
const warningLines = 600;
const maximumLines = 1000;
const maximumLength = 160;
const tabWidth = 4;
const source = /^\.(?:[cm]?[jt]sx?|html|css|py)$/;
interface Finding {
  level: "warning" | "error";
  line: number;
  message: string;
}
function width(line: string) {
  let n = 0;
  for (const c of line) n += c === "\t" ? tabWidth - (n % tabWidth) : 1;
  return n;
}
export function inspect(text: string): Finding[] {
  const lines = text.split(/\r\n?|\n/);
  if (lines.at(-1) === "") lines.pop();
  const findings: Finding[] = [];
  if (lines.length > warningLines) {
    findings.push({
      line: 1,
      level: lines.length > maximumLines ? "error" : "warning",
      message: `${lines.length} lines (limit ${maximumLines}). Split by responsibility and aim for ${warningLines} or fewer.`,
    });
  }
  for (const [i, line] of lines.entries()) {
    const size = width(line);
    if (size > maximumLength)
      findings.push({
        line: i + 1,
        level: "error",
        message: `${size} characters (limit ${maximumLength})`,
      });
  }
  return findings;
}
export async function check(root: string) {
  const files: string[] = execFileSync(
    "git",
    ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
    { cwd: root, encoding: "utf8" },
  ).split("\0");
  let errors = 0,
    warningCount = 0,
    total = 0;
  for (const file of new Set(files)) {
    if (!source.test(extname(file))) continue;
    const path = resolve(root, file);
    // Files deleted from the working tree can still appear in the index.
    if (!(await stat(path, { throwIfNoEntry: false }))?.isFile()) continue;
    total++;
    for (const { level, line, message } of inspect(
      await readFile(path, "utf8"),
    )) {
      if (level === "error") errors++;
      else warningCount++;
      console.error(`${file}:${line}: ${level}: ${message}`);
    }
  }
  console.log(
    `Checked ${total} files. ${warningCount} warnings, ${errors} errors.`,
  );
  return errors;
}
if (import.meta.url === pathToFileURL(resolve(process.argv[1] ?? "")).href) {
  if (await check(process.cwd())) process.exitCode = 1;
}
