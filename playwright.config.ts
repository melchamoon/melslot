import { defineConfig } from "@playwright/test";
import { localPort, localURL, productionPort } from "./e2e/ports.ts";
export default defineConfig({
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
      },
    },
    {
      name: "firefox",
      use: {
        browserName: "firefox",
        launchOptions: { firefoxUserPrefs: { "media.volume_scale": "0.0" } },
      },
    },
  ],
  use: {
    baseURL: localURL,
    viewport: { width: 390, height: 844 },
  },
  webServer: [
    {
      command: `npm run build:local && vite preview --host 127.0.0.1 --port ${localPort} --strictPort --bypass-lock --outDir dist-local`,
      port: localPort,
    },
    {
      command:
        "npm run build:bundle && node tools/portable.ts && " +
        `vite preview --host 127.0.0.1 --port ${productionPort} --strictPort --bypass-lock --outDir dist`,
      port: productionPort,
    },
  ],
});
