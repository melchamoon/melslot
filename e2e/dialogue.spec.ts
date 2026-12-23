import { forceDetails, forceNext } from "./debug.ts";
import { test, expect } from "./fixtures.ts";

test("通常時のベルとリプレイ、セッションの演奏中に吹き出しを重ねない", async ({
  page,
}) => {
  await page.goto("/");

  await page.click("#menu");
  await page.click("#ok");
  const lyric = page.locator(".lyric");
  const spin = async (flag: string) => {
    await forceNext(page, flag);
    await page.click("#lowerPanel");
  };
  const session = async (kind: "cz" | "extra", role: "common" | "replay") => {
    await forceDetails(page, kind, {
      game: "2",
      result: "miss",
      role,
    });
    await page.click("#lowerPanel");
  };
  const finish = async () => {
    for (const key of "123") await page.keyboard.press(key);
  };
  for (const role of ["common", "replay"]) {
    await spin(role);
    await expect(lyric).toBeEmpty();
    await finish();
    await expect(lyric).toBeEmpty();
  }
  for (const kind of ["cz", "extra"] as const) {
    for (const role of ["common", "replay"] as const) {
      await session(kind, role);
      for (const key of "213") {
        await expect(lyric).toBeEmpty();
        await page.keyboard.press(key);
      }
      await expect(lyric).toBeEmpty();
      await expect(page.locator(".performance b")).toHaveText(
        kind === "cz" ? "リズムを掴め…！" : "打ち鳴らせ…！",
      );
      await expect(page.locator("#accent")).toHaveCount(0);
    }
  }

  await forceDetails(page, "high", { result: "fail" });
  await page.click("#lowerPanel");
  await finish();
  await expect(page.locator(".performance b")).toHaveText("火をつけろ…！");
  await expect(lyric.locator("img")).toBeHidden();
  await page.click("#lowerPanel");
  await expect(page.locator("#failure")).toBeVisible({ timeout: 7500 });
  await expect(lyric).toBeEmpty();
});
