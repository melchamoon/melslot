import { chromium, firefox, webkit } from "@playwright/test";

const options = {
  headless: true,
};

export type CameraBrowser = "chrome" | "firefox" | "webkit";

export async function openCamera(mute = true, name: CameraBrowser = "chrome") {
  if (name === "webkit") return webkit.launch(options);
  if (name === "firefox")
    return firefox.launch({
      ...options,
      firefoxUserPrefs: mute ? { "media.volume_scale": "0.0" } : {},
    });
  const launch = {
    ...options,
    args: mute
      ? [
          "--mute-audio",
          "--disable-audio-output",
          "--force-device-scale-factor=2",
        ]
      : ["--force-device-scale-factor=2"],
  };
  if (process.env.CHROME_PATH) {
    return chromium.launch({
      ...launch,
      executablePath: process.env.CHROME_PATH,
    });
  }
  try {
    return await chromium.launch({ ...launch, channel: "chrome" });
  } catch (error) {
    if (!(
      error instanceof Error && /not found|doesn't exist/.test(error.message)
    ))
      throw error;
    return chromium.launch(launch);
  }
}
