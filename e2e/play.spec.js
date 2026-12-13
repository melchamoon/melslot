import { test, expect } from "@playwright/test";
test("回転中にリロードしても続きから遊べる", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  await page.goto("/");
  const click = (id) => page.locator("#" + id).click();
  await page.screenshot({ path: "test-results/start.png" });
  await click("fast");
  await click("menu");
  await page.selectOption("#force", "bell");
  await click("ok");
  await click("start");
  await page.getByLabel("中リール停止").click();
  await page.reload();
  await expect(page.getByLabel("中リール停止")).toBeDisabled();
  await page.getByLabel("右リール停止").click();
  await page.getByLabel("左リール停止").click();
  await expect(page.locator("#coins")).toHaveText("512");
  await expect(page.locator("#games")).toHaveText("1");
  await page.reload();
  await expect(page.locator("#coins")).toHaveText("512");
  expect(errors).toEqual([]);
});
test("CZ、AT、ボーナス、プレミアの動画を再生できる", async ({ page }) => {
  await page.goto("/");
  await page.click("#fast");
  for (const [flag, clip] of Object.entries({
    cz: "session",
    at: "live",
    bonus: "bonus",
    premium: "premium",
  })) {
    await page.click("#menu");
    await page.selectOption("#force", flag);
    await page.click("#ok");
    await page.click("#start");
    await page.keyboard.press("1");
    await page.keyboard.press("2");
    await page.keyboard.press("3");
    await expect(page.locator("video")).toHaveAttribute(
      "src",
      "./assets/" + clip + ".mp4",
    );
    await page.waitForFunction(
      () => document.querySelector("video").currentTime > 0.1,
    );
    await page.click("video");
    await expect(page.locator("video")).toBeHidden();
  }
});
test("音量とミュートを復元し4曲すべてデコードできる", async ({ page }) => {
  await page.goto("/");
  await page.click("#menu");
  await page.locator("#music").fill("70");
  await page.click("#ok");
  await page.click("#sound");
  await page.reload();
  await expect(page.locator("#sound")).toHaveAttribute("aria-pressed", "false");
  await page.click("#menu");
  await expect(page.locator("#music")).toHaveValue("70");
  const durations = await page.evaluate(async () => {
    const ctx = new AudioContext();
    const lengths = [];
    for (const mode of ["normal", "cz", "rush", "bonus"]) {
      const audio = await fetch("./audio/" + mode + ".mp3");
      lengths.push(
        (await ctx.decodeAudioData(await audio.arrayBuffer())).duration,
      );
    }
    await ctx.close();
    return lengths;
  });
  expect(durations.every((d) => d >= 20)).toBe(true);
});
