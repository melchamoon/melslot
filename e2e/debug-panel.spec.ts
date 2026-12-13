import type { Page } from "@playwright/test";
import { flags } from "../src/engine/rules.ts";
import { clips } from "../src/collection.ts";
import { expect, test } from "./fixtures.ts";
import { forceNext, openDebug, toggleAuto } from "./debug.ts";

const saved = (page: Page) =>
  page.evaluate(() => localStorage.getItem("melslot.v1"));
test("PCは右側に3タブを常設し、下段のボタンやキー入力が筐体と競合しない", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/");
  const tools = page.locator("#debugPanel");
  await expect(tools).toBeVisible();
  await expect(page.locator("#debugToggle")).toBeHidden();
  await expect(page.locator(".deck button:visible")).toHaveCount(3);
  await expect(page.getByRole("tab")).toHaveCount(3);
  await expect(page.locator("#force optgroup option")).toHaveCount(
    Object.keys(flags).length,
  );
  const values = await page
    .locator("#force optgroup option")
    .evaluateAll((options) =>
      options.map((option) => option.getAttribute("value")),
    );
  expect(new Set(values)).toEqual(new Set(Object.keys(flags)));
  for (const [width, height] of [
    [1366, 768],
    [1024, 768],
    [1120, 1000],
    [1280, 800],
    [1920, 1080],
    [844, 390],
    [1440, 1000],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(tools).toBeVisible();
    const slot = await page.locator("main").boundingBox();
    const panel = await tools.boundingBox();
    if (!slot || !panel) throw Error("missing local controls");
    expect(slot.x + slot.width / 2).toBeCloseTo(width / 2, 0);
    expect(slot.width).toBeCloseTo(Math.min(width, height * 0.52, 510), 0);
    expect(panel.x).toBeGreaterThan(slot.x + slot.width);
    expect(panel.x + panel.width).toBeLessThanOrEqual(width);
    expect(panel.y + panel.height).toBeLessThanOrEqual(height);
    expect(Math.abs(slot.y - panel.y)).toBeLessThan(1);
    expect(Math.abs(slot.height - panel.height)).toBeLessThan(1);
    expect(
      await tools.evaluate((node) => node.scrollWidth - node.clientWidth),
    ).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.screenshot({
    path: "test-results/" + info.project.name + "/debug.png",
  });
  await page.locator("#tab-draw").press("ArrowRight");
  await expect(page.locator("#tab-run")).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await page.keyboard.press("Space");
  await expect(page.locator("#start")).toHaveText("START");
  await page.locator("#tab-run").press("End");
  await expect(page.locator("#debug-films")).toBeVisible();
  await page.locator("#tab-films").press("Home");
  await page.click('[data-demo="cz"]');
  await expect(page.locator("#debugQueue")).toHaveText("CZ");
  await page.click("#cancelFlag");
  await expect(page.locator("#force")).toHaveValue("");
  await expect(page.locator("#queued")).toBeEmpty();
  await expect(page.locator("#games")).toHaveText("0");
  await page.click("#menu");
  await expect(page.locator("#panel")).not.toContainText(
    /台設定|強制フラグ|オート/,
  );
});

test("小画面では右下から開き、Esc・画面の回転・予約後に筐体へ戻る", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await expect(page.locator("#debugToggle")).toBeVisible();
  await expect(page.locator("#debugPanel")).toBeHidden();
  const slot = page.locator("main");
  const before = await slot.boundingBox();
  await openDebug(page, "run");
  expect(await slot.boundingBox()).toEqual(before);
  await page.check("#debugFast");
  await expect(page.locator("#fast")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(page.locator("#debugPanel")).toBeHidden();
  await openDebug(page, "draw");
  await page.selectOption("#setting", "6");
  await page.selectOption("#force", "cherry");
  await expect(page.locator("#debugPanel")).toBeHidden();
  await page.keyboard.press("Space");
  await expect(page.locator("#start")).toHaveText("STOP");
  await openDebug(page, "draw");
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(page.locator("main")).toHaveJSProperty("inert", false);
  for (const [width, height] of [
    [720, 900],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(page.locator("#debugPanel")).toBeHidden();
    await openDebug(page);
    const rect = await slot.boundingBox();
    if (!rect) throw Error("missing cabinet");
    expect(rect.x + rect.width / 2).toBeCloseTo(width / 2, 0);
    await page.click("#debugClose");
    expect(await slot.boundingBox()).toEqual(rect);
  }
  await page
    .locator(".reel")
    .first()
    .evaluate((reel) => {
      // Start the normal game at index 6, stop on BAR at index 16.
      const spin = reel.querySelector(".strip")!.getAnimations()[0];
      spin.pause();
      spin.currentTime = 393.75;
    });
  for (let i = 0; i < 3; i++) await page.click("#start");
  await expect(page.locator("#pay")).toHaveText("2");
  await page.reload();
  await openDebug(page, "draw");
  await expect(page.locator("#setting")).toHaveValue("6");
  await expect(page.locator("#force")).toHaveValue("");
});

test("全18本を解禁前・演出オフでも液晶で再生し、予約と遊技記録は変えない", async ({
  page,
}) => {
  test.setTimeout(65000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1280, height: 820 });
  await page.goto("/");
  await page.click("#menu");
  await page.selectOption("#moviesMode", "off");
  await page.click("#ok");
  await forceNext(page, "blue");
  const before = await saved(page);
  await openDebug(page, "films");
  const film = page.locator(".lcd > video");
  const names = [
    "opening",
    ...Object.keys(clips),
    "stage-drum",
    "stage-guitar",
    "stage-duo",
  ];
  await expect(page.locator("[data-preview]")).toHaveCount(names.length);
  for (const name of names) {
    await page.click('[data-preview="' + name + '"]');
    await expect(film).toHaveAttribute("src", "./assets/" + name + ".mp4");
    await expect(film).toBeVisible();
    await expect(page.locator("#start")).toHaveText("SKIP");
    await page.waitForFunction(
      () =>
        document.querySelector<HTMLVideoElement>(".lcd > video")!.currentTime >
        0.04,
    );
    await page.click("#endPreview");
    await expect(film).toBeHidden();
    await expect(page.locator("main")).not.toHaveClass(/freeze|rainbow/);
  }
  expect(await saved(page)).toBe(before);
  await expect(page.locator("#queued")).toContainText("青7");
  await page.click("#menu");
  await page.click("#story");
  await page.click("#theater");
  await expect(page.locator(".movie:enabled")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("プレビューに切り替えるとオートは停止し、途中のリールと次回予約を保つ", async ({
  page,
}) => {
  await page.goto("/");
  await forceNext(page, "bell", 4);
  await page.click("#start");
  await page.keyboard.press("2");
  await forceNext(page, "at", 2);
  const before = await saved(page);
  await openDebug(page, "films");
  await page.click('[data-preview="premium"]');
  await expect(page.locator("main")).toHaveClass(/freeze/);
  await page.keyboard.press("1");
  await page.locator(".reel").last().click();
  await page.click("#start");
  await expect(page.locator(".stops button:enabled")).toHaveCount(2);
  expect(await saved(page)).toBe(before);
  for (const key of ["1", "3"]) await page.keyboard.press(key);
  await expect(page.locator("#coins")).toHaveText("512");
  await expect(page.locator("#queued")).toContainText("AT");
  await toggleAuto(page);
  await openDebug(page, "films");
  await page.click('[data-preview="legend"]');
  await expect(page.locator("#auto")).toHaveAttribute("aria-pressed", "false");
  await page.click(".lcd > video");
  await expect(page.locator("#queued")).toContainText("AT");
  await expect(page.locator("#games")).toHaveText("1");
});

test("再読み込み直後の最初の入力を取りこぼさず回転を再開する", async ({
  page,
}) => {
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { code: "Space" }));
    });
  });
  await page.goto("/");
  await expect(page.locator("#start")).toHaveText("STOP");
  await expect(page.locator("#coins")).toHaveText("497");
  await page.reload();
  await expect(page.locator(".stops button:enabled")).toHaveCount(2);
  await expect(page.locator("#coins")).toHaveText("497");
});
