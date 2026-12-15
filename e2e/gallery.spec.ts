import { acceptAward, pauseAwardClock } from "./award-controls.ts";
import { forceNext } from "./debug.ts";
import { test, expect } from "./fixtures.ts";
test("演出図鑑の解禁と再生でメダル・履歴が変わらない", async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await pauseAwardClock(page);
  await page.goto("/");
  await page.click("#menu");
  await page.click("#story");
  await page.click("#theater");
  await expect(page.locator(".movie")).toHaveCount(8);
  await expect(page.locator(".movie:enabled")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await forceNext(page, "cz");
  await page.click("#lowerPanel");
  for (const i of ["1", "2", "3"]) await page.keyboard.press(i);
  await acceptAward(page, "paused");
  await page.clock.resume();
  await page.reload();
  const saved = () => page.evaluate(() => localStorage.getItem("melslot.v2"));
  const before = await saved();
  await page.click("#menu");
  await page.click("#story");
  await page.click("#theater");
  await expect(page.locator(".movie:enabled")).toHaveCount(1);
  await page
    .locator(".movie img")
    .evaluateAll((images: HTMLImageElement[]) =>
      Promise.all(images.map((img) => img.decode())),
    );
  await page.screenshot({
    path: "test-results/" + testInfo.project.name + "/theater.png",
  });
  await page.click('[data-clip="session"]');
  await page.waitForFunction(
    () =>
      document.querySelector<HTMLVideoElement>("#screening")!.currentTime >
      0.15,
  );
  await page.click("#screening");
  await expect(page.locator("#again")).toBeEnabled();
  await page.click("#again");
  await expect(page.locator("#screening")).toBeVisible();
  await page.click("#back");
  await expect(page.locator("dialog")).toContainText("演出図鑑");
  await page.click("#musicroom");
  await page.click('[data-track="upper"]');
  await expect(page.locator('[data-track="upper"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.screenshot({
    path: "test-results/" + testInfo.project.name + "/soundroom.png",
  });
  await page.keyboard.press("Escape");
  expect(await saved()).toBe(before);
  expect(errors).toEqual([]);
});
test("回転中に演出図鑑や楽曲を開いても停止位置を保持", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await page.click("#lowerPanel");
  await page.keyboard.press("2");
  await page.click("#menu");
  await page.click("#story");
  for (const id of ["musicroom", "theater", "stories"]) {
    await page.click("#" + id);
    expect(
      await page
        .locator("dialog")
        .evaluate((d) => d.scrollWidth - d.clientWidth),
    ).toBeLessThanOrEqual(1);
  }
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("中リール停止")).toBeDisabled();
  await page.keyboard.press("1");
  await page.keyboard.press("3");
  await expect(page.locator("#games")).toHaveText("1");
});
