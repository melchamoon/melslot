import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { segments } from "./capture/segments.ts";
import { preflight } from "./preflight.ts";
import { recordSegments, stageRelease } from "./staging.ts";

const argv = process.argv.slice(2);
const menuOnly = argv[0] === "--menu";
if (argv.length > Number(menuOnly))
  throw Error("Usage: node tools/showcase/run.ts [--menu]");
const flags = new AbortController();
const interrupt = () => flags.abort();
process.once("SIGINT", interrupt);
process.once("SIGTERM", interrupt);

function run(command: string, ...args: string[]) {
  flags.signal.throwIfAborted();
  return new Promise<void>((done, fail) => {
    const child = spawn(command, args, { stdio: "inherit" });
    const stop = () => child.kill("SIGTERM");
    flags.signal.addEventListener("abort", stop, { once: true });
    child.once("error", fail);
    child.once("close", (status, signal) => {
      flags.signal.removeEventListener("abort", stop);
      if (status === 0) done();
      else
        fail(
          Error(
            command + " " + args.join(" ") + " (" + (signal ?? status) + ")",
          ),
        );
    });
  });
}

function python(task: string, ...args: string[]) {
  return run("python3", "-B", "tools/showcase/" + task + ".py", ...args);
}

async function build(work: string, out: string) {
  const npm = process.env.npm_execpath;
  const mode = menuOnly ? "build:production" : "build";
  console.log("本体をビルドします");
  if (npm) await run(process.execPath, npm, "run", mode);
  else await run("npm", "run", mode);
  await run(process.execPath, "tools/portable.ts", out);
  if (!menuOnly) {
    await recordSegments(
      work,
      (part) => {
        console.log(
          "収録と編集 %d/%d %s",
          segments.indexOf(part) + 1,
          segments.length,
          part,
        );
        return run(
          process.execPath,
          "tools/showcase/capture/run.ts",
          work,
          part,
        );
      },
      (part) => python("media/render", work, out, part),
    );
    console.log("4本の動画とポスターを仕上げます");
    await python("media/render", work, out, "all");
    console.log("制作キットを組み立てます");
    await python("studio/build", work, out);
  }
  console.log("メニューと配布ZIPを作成し、収録内容を確認します");
  await python("menu/build", out, "--zip");
  await python("verify", out);
  flags.signal.throwIfAborted();
}

try {
  const path = await preflight(menuOnly);
  if (path) process.env.BLENDER = path;
  await stageRelease(resolve("standalone"), menuOnly, build);
  console.log("配布先:", resolve("standalone"));
} catch (error) {
  console.error(error);
  process.exitCode = 1;
}
