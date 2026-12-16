import { cpSync, existsSync } from "node:fs";
import { relative } from "node:path";
import { defineConfig, resolveConfig, type Plugin } from "vite";
import { publishable } from "./tools/public-files.ts";

// A custom fs.deny replaces Vite's list. Keep its full, version-specific
// defaults for keys, credentials and local Git metadata.
async function protectedFiles() {
  const defaults = await resolveConfig(
    { configFile: false, envDir: false },
    "serve",
  );
  return [...defaults.server.fs.deny, "**/assets/source/**"];
}

const studioAssets = new Set([
  "assets/clear.jpg",
  "assets/solo.jpg",
  "assets/episode.mp4",
]);
const previewFilms = new Set(["assets/session.mp4", "assets/legend.mp4"]);

const copyPublic: Plugin = {
  name: "melslot:copy-public",
  apply: "build",
  // Vite has prepared the output directory; bundled chunks are written
  // after this hook, so they still take precedence over public files.
  generateBundle({ dir }, _bundle, write) {
    const { publicDir } = this.environment.config;
    if (!write || !dir || !publicDir || !existsSync(publicDir)) return;
    const debug = this.environment.config.define?.SLOT_LOCAL_DEBUG === true;
    cpSync(publicDir, dir, {
      recursive: true,
      dereference: true,
      filter(file) {
        const path = relative(publicDir, file).replaceAll("\\", "/");
        // Showcase tools read their source media directly from public/.
        return (
          publishable(path) &&
          !studioAssets.has(path) &&
          (debug ||
            (path !== "posters" &&
              !path.startsWith("posters/") &&
              !previewFilms.has(path)))
        );
      },
    });
  },
};

export default defineConfig(async ({ command, mode }) => ({
  // Builds and browser tests can run alongside a live game.
  server: {
    fs: command === "serve" ? { deny: await protectedFiles() } : undefined,
    watch: {
      ignored: [
        "**/dist-local/**",
        "**/standalone/**",
        "**/test-results/**",
        "**/playwright-report/**",
      ],
    },
  },
  build: { copyPublicDir: false },
  plugins: [copyPublic],
  define: {
    SLOT_LOCAL_DEBUG:
      process.env.VERCEL !== "1" &&
      (mode === "debug" || (command === "serve" && mode === "development")),
  },
}));
