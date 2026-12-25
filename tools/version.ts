import { execFileSync } from "node:child_process";

/** The commit of a build and its time in Japan. The settings show it as it is. */
export function version() {
  const given = process.env.SLOT_VERSION;
  if (given) return given;
  // Vercel receives the files without the Git repository.
  if (process.env.VERCEL === "1")
    throw Error(
      "コミットの情報がありません。vercel を直接使わず、make deploy で配信してください",
    );
  return execFileSync(
    "git",
    [
      "log",
      "-1",
      "--abbrev=8",
      "--date=format-local:%Y/%m/%d %H:%M",
      "--format=%h (%cd)",
    ],
    { encoding: "utf8", env: { ...process.env, TZ: "Asia/Tokyo" } },
  ).trim();
}

if (import.meta.main) console.log(version());
