import { acceptAward } from "./award-controls.ts";
import { beforeBlue } from "../test/blue-flow.ts";
import { forceNext } from "./debug.ts";
import { test, expect } from "./fixtures.ts";
test("演出図鑑の解禁と再生でメダル・履歴が変わらない", async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.click("#menu");
  await page.click("#story");
  await page.click("#theater");
  await expect(page.locator(".movie")).toHaveCount(14);
  await expect(page.locator(".movie:enabled")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await forceNext(page, "blue");
  await page.click("#lowerPanel");
  for (const i of ["1", "2", "3"]) await page.keyboard.press(i);
  await acceptAward(page);
  await page.reload();
  const saved = () => page.evaluate(() => localStorage.getItem("melslot.v1"));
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
  await page.click('[data-clip="blue"]');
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

for (const upper of [false, true]) {
  const tier = upper ? "上位ライブRUSH" : "通常のライブRUSH";
  test(`${tier}で自然抽選の青7に当選し、対応する映像だけ再生・図鑑に記録する`, async ({
    page,
  }) => {
    const clip = upper ? "premium" : "blue";
    const other = upper ? "blue" : "premium";
    await page.goto("/");
    await page.evaluate((s) => {
      localStorage.setItem(
        "melslot.v1",
        JSON.stringify({ s, sound: false, levels: {} }),
      );
    }, beforeBlue(upper));
    await page.reload();
    await expect(page.locator(".lcd > video")).toBeHidden();
    await page.keyboard.press("2");
    await acceptAward(page);
    const film = page.locator("#awardArt > video");
    await expect(film).toHaveClass(/ready/);
    await expect(film).toHaveAttribute(
      "src",
      new RegExp("/" + clip + "[.]mp4$"),
    );
    await expect(page.locator("main")).toHaveAttribute("data-music", "bonus");
    await expect
      .poll(() => film.evaluate((v: HTMLVideoElement) => v.currentTime))
      .toBeGreaterThan(0.1);
    await expect(film).toHaveJSProperty("muted", true);
    await expect(page.locator("#stage")).toHaveText("BLUE BONUS");
    await expect(page.locator("#attack")).toBeVisible();
    await page.reload();
    await page.click("#menu");
    await page.click("#story");
    await page.click("#theater");
    await expect(page.locator('[data-clip="' + clip + '"]')).toBeEnabled();
    const locked = page.locator('[data-clip="' + other + '"]');
    await expect(locked).toBeDisabled();
    await expect(locked).toContainText(
      upper ? "通常のライブRUSHで青7に当選" : "上位ライブRUSHで青7に当選",
    );
    await page.keyboard.press("Escape");
  });
}
