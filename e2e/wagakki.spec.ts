import type { Page } from "@playwright/test";
import { forceDetails } from "./debug.ts";
import { test, expect, pullLever } from "./fixtures.ts";

async function begin(page: Page, kind = "extra") {
  await page.addInitScript(() => {
    Math.random = () => 0.99;
  });
  await page.goto("/");
  await forceDetails(page, kind, { result: "miss", game: "1", role: "replay" });
  await pullLever(page);
  await expect(page.locator(".spinning")).toHaveCount(3);
}

for (const [kind, prefix, title, first] of [
  ["extra", "wa", "和楽器セッション", "和太鼓"],
  ["cz", "cz", "セッション", "ドラム"],
  ["high", "high", "超セッション", "ドラム"],
]) {
  test(
    title + "の専用カットと残りGをメニュー・再読み込み後も保つ",
    async ({ page }) => {
      await begin(page, kind);
      const screen = page.locator(".lcd");
      const shot = screen.locator(".performance > img").last();
      await expect(screen.locator("#stage")).toHaveText(title);
      await expect(screen.locator("#count")).toHaveText("残り 8 G");
      await expect(screen.locator(".star-path [data-current]")).toHaveText(
        first,
      );
      await expect(screen.locator(".lyric")).toBeEmpty();
      await expect(shot).toHaveAttribute(
        "src",
        new RegExp(prefix + "-intro.webp$"),
      );
      await page.keyboard.press("2");
      await expect(shot).toHaveAttribute("data-cut", "beat");
      await page.click("#menu");
      await page.click("#ok");
      await expect(shot).toHaveAttribute("data-cut", "beat");
      await page.keyboard.press("1");
      await expect(shot).toHaveAttribute("data-cut", "strike");
      await page.keyboard.press("3");
      await expect(screen.locator(".performance .focus-lines")).toBeVisible();
      await expect(screen.locator("#count")).toHaveText("残り 7 G");
      await page.reload();
      await expect(screen.locator("#count")).toHaveText("残り 7 G");
      await expect(shot).toHaveAttribute("data-close", "");
      await expect(shot).not.toHaveAttribute("data-enter");
      await expect(screen.locator(".session-answer")).toHaveCount(0);
      await pullLever(page);
      await expect(screen.locator(".session-answer .rewind")).toHaveCount(1);
    },
  );
}
for (const width of [320, 390, 1440]) {
  test.describe(width + "px", () => {
    test.use({ viewport: { width, height: width > 320 ? 890 : 568 } });
    test("和楽器の見出し・残りG・煽りと4パートが重ならない", async ({
      page,
    }) => {
      await begin(page);
      for (const key of "321") await page.keyboard.press(key);
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      const boxes = await page.locator(".lcd").evaluate((lcd) => {
        const box = (s: string) =>
          lcd.querySelector(s)!.getBoundingClientRect();
        return {
          title: box("#stage"),
          count: box("#count"),
          call: box(".session-call b"),
          meter: box(".star-path"),
          lcd: lcd.getBoundingClientRect(),
        };
      });
      expect(boxes.title.right).toBeLessThanOrEqual(boxes.count.left);
      expect(boxes.call.bottom).toBeLessThanOrEqual(boxes.meter.top);
      expect(boxes.meter.bottom).toBeLessThanOrEqual(boxes.lcd.bottom);
      await expect(page.locator(".star-path span")).toHaveText([
        "和太鼓",
        "三味線",
        "掛け合い",
        "合奏",
      ]);
    });
  });
}
