import { test, expect } from "@playwright/test";
test("ストーリーと押し順に対応したボイスを再生し、ミュートで止める", async ({
  page,
}) => {
  const failures = [];
  page.on("pageerror", (e) => failures.push(e.message));
  await page.addInitScript(() => {
    window.cues = [];
    const { start } = AudioBufferSourceNode.prototype;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer?.duration > 60 && args[2] > 0) {
        window.cues.push([args[1], args[2]]);
      }
      return start.apply(this, args);
    };
  });
  await page.goto("/");
  await page.click("#story");
  await page.click(".chapter:enabled");
  await page.click("#listen");
  await page.waitForFunction(() => window.cues.length > 0);
  const line = await page.evaluate(() => window.cues[0]);
  expect(line[1]).toBeGreaterThan(2);
  await page.keyboard.press("Escape");
  await page.click("#fast");
  for (const force of ["at", "bell"]) {
    await page.click("#menu");
    await expect(page.locator("dialog")).toContainText("VOICEVOX Nemo");
    await page.selectOption("#force", force);
    await page.click("#ok");
    await page.click("#start");
    if (force === "at") {
      for (const key of ["1", "2", "3"]) await page.keyboard.press(key);
      await page.click("video");
    }
  }
  const buttons = page.locator(".stops button");
  const first = await buttons.evaluateAll((xs) =>
    xs.findIndex((b) => b.dataset.nav === "1"),
  );
  await page.waitForFunction(() => window.cues.at(-1)[0] > 42);
  const last = await page.evaluate(() => window.cues.at(-1));
  expect(last[0]).toBeCloseTo([42.9893, 43.68, 44.2427][first], 1);
  await page.click("#sound");
  await page.click("#story");
  await page.locator(".chapter:enabled").first().click();
  await expect(page.locator("#listen")).toBeDisabled();
  expect(failures).toEqual([]);
});
