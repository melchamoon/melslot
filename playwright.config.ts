import { defineConfig } from "@playwright/test";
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
    baseURL: "http://127.0.0.1:4373/",
    viewport: { width: 390, height: 844 },
  },
  webServer: [
    {
      command:
        "npm run build:local && vite preview --host 127.0.0.1 --port 4373 --strictPort --bypass-lock --outDir dist-local",
      port: 4373,
    },
    {
      command:
        "npm run portable && vite preview --host 127.0.0.1 --port 4374 --strictPort --bypass-lock --outDir dist",
      port: 4374,
    },
  ],
});
