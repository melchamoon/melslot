import { test, expect } from "@playwright/test";
const shot = (page, info, name) =>
  page.screenshot({
    path: "test-results/" + info.project.name + "/" + name + ".png",
  });
test("初回からOPを声と字幕付きで最後まで再生でき、メダルは使わない", async ({
  page,
}, info) => {
  test.setTimeout(42000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    window.cues = [];
    const { start } = AudioBufferSourceNode.prototype;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer?.duration > 60 && args[2]) window.cues.push(args[1]);
      return start.apply(this, args);
    };
  });
  await page.goto("/");
  await page.click("#story");
  await page.locator("#opening img").evaluate((img) => img.decode());
  await shot(page, info, "book");
  await page.click("#opening");
  const film = page.locator("#screening");
  await expect(film).toBeVisible();
  await expect(page.locator("#caption")).toContainText("あの曲");
  await shot(page, info, "op");
  await expect(page.locator("#caption")).toContainText("ギター、任せて！", {
    timeout: 8600,
  });
  await page.waitForFunction(
    () => document.querySelector("#screening").currentTime > 14.87,
  );
  await shot(page, info, "title");
  await expect(film).toBeHidden();
  expect(await page.evaluate(() => window.cues)).toEqual(
    expect.arrayContaining([18.904, 1.7467, 3.2907]),
  );
  await expect(page.locator("#again")).toBeEnabled();
  await page.click("#again");
  await expect(film).toBeVisible();
  await page.click("#back");
  await expect(page.locator("#opening")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#coins")).toHaveText("500");
  await expect(page.locator("#games")).toHaveText("0");
  expect(errors).toEqual([]);
});
test("無操作のデモは無音。最初のSTARTで中断し、そのタップで回せる", async ({
  page,
}, info) => {
  await page.addInitScript(() => {
    const timeout = window.setTimeout;
    window.setTimeout = (fn, ms, ...args) =>
      timeout(fn, ms === 15000 ? 300 : ms, ...args);
  });
  await page.goto("/");
  const film = page.locator("video.attract");
  await expect(film).toBeVisible();
  expect(await film.evaluate((v) => v.muted)).toBe(true);
  await shot(page, info, "attract");
  await page.click("#start");
  await expect(film).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator("#coins")).toHaveText("497");
  await page.reload();
  await page.waitForTimeout(650);
  await expect(film).toHaveCount(0);
});
