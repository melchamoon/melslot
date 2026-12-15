import { forceDetails, forceNext } from "./debug.ts";
import { test, expect } from "./fixtures.ts";

test("通常時のベルとリプレイ、CZの対象外の役で演出を足さない", async ({
  page,
}, info) => {
  await page.goto("/");

  await page.click("#menu");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.click("#ok");
  const lyric = page.locator(".lyric");
  const spin = async (flag: string) => {
    await forceNext(page, flag);
    await page.click("#lowerPanel");
  };
  const session = async (kind: "cz" | "extra", role: "bell" | "replay") => {
    await forceDetails(page, kind, {
      result: "miss",
      role,
      freeze: "none",
    });
    await page.click("#lowerPanel");
  };
  const finish = async () => {
    for (const key of "123") await page.keyboard.press(key);
  };
  for (const role of ["bell", "replay"]) {
    await spin(role);
    await expect(lyric).toBeEmpty();
    await finish();
    await expect(lyric).toBeEmpty();
  }
  await session("cz", "replay");
  await expect(lyric).toBeEmpty();
  await finish();
  await session("cz", "bell");
  const speaker = await lyric.getAttribute("data-actor");
  expect(speaker).toMatch(/^[MN]$/);
  const first = await lyric.innerText();
  await page.keyboard.press("2");
  await expect(lyric).toHaveText(first);
  await page.keyboard.press("1");
  await expect(lyric).not.toHaveText(first);
  const reply = await lyric.innerText();
  await expect(lyric).toHaveAttribute(
    "data-actor",
    speaker === "M" ? "N" : "M",
  );
  await expect(lyric).not.toContainText(/ベル|スイカ|チェリー|リプレイ|狙え/);
  await page.reload();
  await expect(lyric).toHaveText(reply);
  await page.screenshot({
    path: "test-results/" + info.project.name + "/reply.png",
  });
  await page.keyboard.press("3");
  await expect(lyric).toHaveText(reply);
  await expect(lyric.locator("img")).toBeVisible();
  await session("extra", "bell");
  await expect(lyric).toBeEmpty();
  await finish();
  await session("extra", "replay");
  await expect(lyric).not.toBeEmpty();
  await expect(page.locator("#accent")).toHaveCount(0);
  await finish();

  // A deciding stop must clear even a real reply, not leave it under the result.
  await forceDetails(page, "high", {
    result: "fail",
    role: "replay",
    freeze: "none",
  });
  await page.click("#lowerPanel");
  await page.keyboard.press("1");
  await page.keyboard.press("3");
  await expect(lyric.locator("img")).toBeVisible();
  await page.keyboard.press("2");
  await expect(page.locator("#suspense")).toBeVisible();
  await expect(lyric).toBeEmpty();
  await page.click("#lowerPanel");
  await expect(page.locator("#failure")).toBeVisible();
  await expect(lyric).toBeEmpty();
});
