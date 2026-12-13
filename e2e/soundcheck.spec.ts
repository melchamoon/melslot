import { listenForClicks } from "./observe.ts";
import { test, expect } from "./fixtures.ts";
test("12発のメトロノームを音声クロックで予約し、測定後に適用した補正値だけを保存する", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(listenForClicks);
  await page.goto("/");
  await page.click("#menu");
  await page.locator("#timing").fill("-35");
  await page.click("#startCheck");
  const clocks = await page.evaluate(() => window.clocks);
  expect(clocks).toHaveLength(12);
  for (const [i, [at, freq]] of clocks.entries()) {
    expect(at - clocks[0][0]).toBeCloseTo(i * 0.6, 4);
    expect(freq).toBe(i % 4 === 0 ? 1670 : 1230);
  }
  await expect(page.locator("#checkState")).toBeVisible();
  // Time-shift readouts on the audio clock; the browser still schedules
  // real Web Audio clicks. Include a second touch and a single very late tap.
  await page.evaluate(() => {
    const ctx = window.metronome;
    // Output latency can change while the device is warming up. Use a
    // fixed, non-zero delay with the synthetic tap times on this clock.
    Object.defineProperty(ctx, "outputLatency", {
      configurable: true,
      value: 0.037,
    });
    const origin = window.clocks[4][0] + 0.037;
    const advance = (t: number) =>
      Object.defineProperty(ctx, "currentTime", {
        configurable: true,
        value: origin + t,
      });
    for (const [i, dt] of [
      0.045, 0.053, 0.205, 0.04, 0.034, 0.038, 0.044, 0.042,
    ].entries()) {
      advance(i * 0.6 + dt);
      document.querySelector<HTMLButtonElement>("#tapTest")!.click();
      document.querySelector<HTMLButtonElement>("#tapTest")!.click();
    }
    advance(4.48 + 0.1);
  });
  await expect(page.locator("#applyCheck")).toBeVisible();
  await expect(page.locator("#checkState")).toHaveText("+45 ms");
  await expect(page.locator(".heard")).toHaveCount(8);
  const value = () =>
    page.evaluate(
      () => JSON.parse(localStorage.getItem("melslot.v1")!).s.timing,
    );
  expect(await value()).toBe(-35);
  await page.screenshot({
    path: "test-results/" + info.project.name + "/check.png",
  });
  await page.evaluate(() => {
    Reflect.deleteProperty(window.metronome, "currentTime");
    Reflect.deleteProperty(window.metronome, "outputLatency");
  });
  await page.click("#applyCheck");
  await expect(page.locator("#timing")).toHaveValue("45");
  await page.reload();
  expect(await value()).toBe(45);
  expect(errors).toEqual([]);
});
test("メトロノームを画面非表示で中止。再測定を途中で閉じてもリールを再開できる", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await page.click("#lowerPanel");
  await page.keyboard.press("1");
  await page.click("#menu");
  await page.click("#startCheck");
  await page.waitForTimeout(470);
  await page.screenshot({
    path: "test-results/" + info.project.name + "/clicks.png",
  });
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
    Reflect.deleteProperty(document, "hidden");
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.locator("#checkMessage")).toContainText("中止");
  await expect(page.locator("#applyCheck")).toBeHidden();
  await page.click("#checkAgain");
  await expect(page.locator("#tapTest")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.keyboard.press("3");
  await page.keyboard.press("2");
  await expect(page.locator("#games")).toHaveText("1");
  await page.click("#sound");
  await page.click("#menu");
  await page.click("#startCheck");
  await expect(page.locator("#checkWarning")).toBeVisible();
  await expect(page.locator("#tapTest")).toHaveCount(0);
});
