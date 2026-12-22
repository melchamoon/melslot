import { readdirSync } from "node:fs";
import { join } from "node:path";

export const githubActions =
  process.env.CI === "true" && process.env.GITHUB_ACTIONS === "true";

export const fullTestError =
  "全件テストは GitHub Actions 専用です。変更に関係する node --test test/<対象>.test.ts を指定してください。";

// Playwright は位置引数を正規表現として扱う。実在するファイル名だけを
// 設定の testMatch にも渡し、オプションの値や追加の正規表現で対象を広げさせない。
export function localSpecs(cwd: string, files: string[]) {
  const available = readdirSync(join(cwd, "e2e"), { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".spec.ts"))
    .map((entry) => "e2e/" + entry.name);
  const selected = new Set(files.map((file) => file.replace(/^\.\//, "")));
  if (
    !selected.size ||
    selected.size >= available.length ||
    [...selected].some((file) => !available.includes(file))
  )
    return null;
  return [...selected];
}
