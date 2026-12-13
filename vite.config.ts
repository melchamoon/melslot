import { defineConfig } from "vite";

export default defineConfig(({ command, mode }) => ({
  // Builds and browser tests can run alongside a live game.
  server: {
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
