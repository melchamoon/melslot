import type { Locator } from "@playwright/test";

// WebKit resolves document.fonts.ready only after the page has loaded.
// A test that holds an asset request keeps it loading, so Playwright's own
// font wait never ends. Wait for the faces in use, then skip that wait.
export async function heldScreenshot(target: Locator, path: string) {
  await target.evaluate(() =>
    Promise.all(
      [...document.fonts]
        .filter((face) => face.status === "loading")
        .map((face) => face.loaded),
    ),
  );
  const key = "PW_TEST_SCREENSHOT_NO_FONTS_READY";
  const previous = process.env[key];
  process.env[key] = "1";
  try {
    await target.screenshot({ path });
  } finally {
    if (previous === undefined) delete process.env[key];
    else process.env[key] = previous;
  }
}
