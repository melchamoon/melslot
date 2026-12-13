import { defineConfig, resolveConfig } from "vite";

// A custom fs.deny replaces Vite's list. Keep its full, version-specific
// defaults for keys, credentials and local Git metadata.
async function protectedFiles() {
  const defaults = await resolveConfig(
    { configFile: false, envDir: false },
    "serve",
  );
  return [...defaults.server.fs.deny, "**/assets/source/se/**"];
}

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
  define: {
    SLOT_LOCAL_DEBUG:
      process.env.VERCEL !== "1" &&
      (mode === "debug" || (command === "serve" && mode === "development")),
  },
}));
