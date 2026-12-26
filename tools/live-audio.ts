import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { promisify } from "node:util";
import { normalizePath, type Plugin } from "vite";

const run = promisify(execFile);
const settleMs = 300;
const audioFile =
  /^(?:assets\/[^/.][^/]*\.(?:encore|sfx|score)|public\/audio\/[^/.][^/]*\.(?:mp3|parody))$/;

// `make run` passes the revision it has just restored. Without it, as in
// `npm run dev`, the server keeps whatever audio is on disk. The variable
// also survives the restart that follows a change to the Vite config.
const pinVariable = "MELSLOT_AUDIO_PIN";

function pinned(root: string) {
  try {
    return readFileSync(join(root, "private-assets.sha"), "utf8").trim();
  } catch {
    return ""; // Git removes the file for a moment while updating it.
  }
}

/** Restores newly pinned audio and reloads the page when a recording changes. */
export function liveAudio(): Plugin {
  let root = "";
  let timer: ReturnType<typeof setTimeout> | undefined;
  let closed = false;
  const local = (file: string) => normalizePath(relative(root, file));
  return {
    name: "melslot:live-audio",
    apply: "serve",
    configResolved(config) {
      root = config.root;
    },
    configureServer(server) {
      const { logger } = server.config;
      let busy = false;
      let changed = false;

      async function restore() {
        const before = process.env[pinVariable];
        const pin = pinned(root);
        if (!before || !pin || pin === before) return false;
        // Claim the revision first, so a restarted server does not repeat it.
        process.env[pinVariable] = pin;
        try {
          const { stdout } = await run("python3", ["tools/private-assets.py"], {
            cwd: root,
          });
          logger.info("音源を更新しました: " + stdout.trim(), {
            timestamp: true,
          });
          return true;
        } catch (error) {
          process.env[pinVariable] = before;
          const detail =
            error instanceof Error && "stderr" in error
              ? String(error.stderr).trim()
              : "";
          logger.error(
            "音源を更新できませんでした: " + (detail || String(error)),
            { timestamp: true },
          );
          return false;
        }
      }

      async function settle() {
        if (busy) return schedule();
        busy = true;
        const restored = await restore();
        busy = false;
        // The restored files are still being reported. Reload once after them.
        if (restored) return schedule();
        if (!changed || closed) return;
        changed = false;
        server.environments.client.hot.send({ type: "full-reload", path: "*" });
      }

      function schedule() {
        clearTimeout(timer);
        if (!closed) timer = setTimeout(() => void settle(), settleMs);
      }

      server.watcher.on("all", (_event, file) => {
        const path = local(file);
        if (audioFile.test(path)) changed = true;
        else if (path !== "private-assets.sha") return;
        schedule();
      });
      // One pull can change both the config and the pin before this restart.
      schedule();
    },
    // Vite would reload at once for the inlined bank, before the other files.
    hotUpdate({ file }) {
      return audioFile.test(local(file)) ? [] : undefined;
    },
    buildEnd() {
      closed = true;
      clearTimeout(timer);
    },
  };
}
