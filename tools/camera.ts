import { chromium } from "@playwright/test";

const options = {
  headless: true,
};

export async function openCamera(mute = true) {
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
