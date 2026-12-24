import { defineConfig } from "@playwright/test";
import { localPort, localURL, productionPort } from "../e2e/ports.ts";
const localServer = {
  command: `npm run build:local && vite preview --host 127.0.0.1 --port ${localPort} --strictPort --bypass-lock --outDir dist-local`,
  port: localPort,
};
const productionServer = {
  command:
    "npm run build:bundle && node tools/portable.ts && " +
    `vite preview --host 127.0.0.1 --port ${productionPort} --strictPort --bypass-lock --outDir dist`,
  port: productionPort,
};
const quiet = { "media.volume_scale": "0.0" };

export function e2eConfig(build: "local" | "both") {
  return defineConfig({
    testDir: "./e2e",
    workers: process.platform === "darwin" && !process.env.CI ? 4 : 3,
    projects: [
      {
        name: "chrome",
        use: { channel: "chrome", launchOptions: { args: ["--mute-audio"] } },
      },
      {
        name: "webkit",
        use: {
          browserName: "webkit",
          hasTouch: true,
          isMobile: true,
          deviceScaleFactor: 2,
          // WebKit on Linux plays a film from a buffer on disk, which stalls
          // finale.mp4 for good after four frames. Safari has no such buffer.
          launchOptions:
            process.platform === "linux"
              ? {
                  env: {
                    ...process.env,
                    WPE_SHELL_DISABLE_MEDIA_DISK_CACHE: "1",
                  },
                }
              : {},
        },
      },
      {
        name: "firefox",
        use: {
          browserName: "firefox",
          // The CI runners have no display and no GPU. Let WebGL2 draw in
          // software there, as Chrome does: past the blocklist, and through
          // EGL, which needs no X server.
          launchOptions: process.env.CI
            ? {
                firefoxUserPrefs: { ...quiet, "webgl.force-enabled": true },
                env: { ...process.env, MOZ_WEBGL_FORCE_EGL: "1" },
              }
            : { firefoxUserPrefs: quiet },
        },
      },
    ],
    use: {
      baseURL: localURL,
      viewport: { width: 390, height: 844 },
    },
    webServer:
      build === "local" ? [localServer] : [localServer, productionServer],
  });
}
