import type { Page } from "@playwright/test";
import { forceNext, forceDetails } from "./debug.ts";
import { test, expect } from "./fixtures.ts";
import { acceptAward } from "./award-controls.ts";

async function settle(page: Page) {
  await page.click("#lowerPanel");
  for (const key of "123") await page.keyboard.press(key);
}
async function setup(page: Page, key: string) {
  await forceNext(page, key);
  await settle(page);
  await expect(page.locator("#suspense")).toBeVisible();
  await expect(page.locator("#awardArt")).toBeHidden();
  await expect(page.locator(".light-guide,.frame[data-reveal]")).toHaveCount(0);
}

for (const [flag, tone, title] of [
  ["cz", "cyan", "セッション"],
  ["blue", "rainbow", "BLUE BONUS"],
] as const) {
  test(
    flag + "は次のレバーで中段点灯と導光板を同期し、3秒後の第1停止を受け付ける",
    async ({ page }, info) => {
      await page.goto("/");
      await setup(page, flag);
      await page.click("#menu");
      await page.check("#manualBet");
      await page.click("#ok");
      await page.click("#lowerPanel");
      await expect(page.locator("#lowerPanel")).toHaveAttribute(
        "data-action",
        "lever",
      );
      await expect(page.locator("#suspense")).toBeVisible();
      await page.reload();
      await expect(page.locator("#awardArt")).toBeHidden();
      const timing = page.evaluate(
        () =>
          new Promise<{ delay: number; synced: boolean }>((resolve) => {
            let start = 0;
            let synced = false;
            const observer = new MutationObserver(() => {
              if (!start && document.querySelector(".light-guide")) {
                start = performance.now();
                synced =
                  document.querySelectorAll("#reels .hit-lit").length === 3 &&
                  !!document.querySelector('.frame[data-reveal="session"]');
              }
              if (
                start &&
                document.querySelectorAll(".spinning").length === 3
              ) {
                observer.disconnect();
                resolve({ delay: performance.now() - start, synced });
              }
            });
            observer.observe(document.querySelector("main")!, {
              subtree: true,
              attributes: true,
              childList: true,
            });
          }),
      );
      await page.click("#lowerPanel");
      await expect(page.locator(".light-guide")).toHaveAttribute(
        "data-tone",
        tone,
      );
      await expect(page.locator(".frame")).toHaveAttribute("data-glow", tone);
      await expect(page.locator("#stage")).toBeHidden();
      await expect(page.locator("#count")).toBeHidden();
      await expect(page.locator("#suspense")).toBeHidden();
      await expect(page.locator("#awardArt")).toBeHidden();
      await expect(page.locator(".spinning")).toHaveCount(0);
      await expect(page.locator(".spinning")).toHaveCount(3);
      const { delay, synced } = await timing;
      expect(synced).toBe(true);
      expect(delay).toBeGreaterThanOrEqual(2900);
      expect(delay).toBeLessThan(4000);
      await expect(page.locator("#awardArt b")).toHaveText(title);
      await expect(page.locator("#awardArt>img")).toBeVisible();
      await expect(page.locator("#awardArt>video,.light-guide")).toHaveCount(0);
      if (flag === "blue") await expect(page.locator("#attack")).toBeVisible();
      await page.screenshot({
        path: "test-results/" + info.project.name + "/win-" + flag + ".png",
      });
      await page.getByLabel("右リール停止").click();
      await expect(page.locator(".spinning")).toHaveCount(2);
      await expect(page.locator("#awardArt")).toBeHidden();
      await expect(page.locator("#attack")).toBeHidden();
      await expect(page.locator("#games")).toHaveText("1");
      await page.reload();
      await expect(page.locator("#awardArt")).toBeHidden();
      await expect(page.locator(".spinning")).toHaveCount(2);
    },
  );
}
test("軽量・オフ・動き抑制では成功絵から動画を読まない", async ({ page }) => {
  const movies: string[] = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/assets/bonus.mp4")) movies.push(r.url());
  });
  await page.goto("/");
  for (const mode of ["major", "off", "reduce"]) {
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    if (mode === "reduce") await page.emulateMedia({ reducedMotion: "reduce" });
    else {
      await page.click("#menu");
      await page.selectOption("#moviesMode", mode);
      await page.click("#ok");
    }
    await setup(page, "bonus");
    if (mode === "major") await acceptAward(page);
    else await page.click("#lowerPanel");
    await expect(page.locator("#awardArt")).toBeVisible();
    await expect(page.locator(".spinning")).toHaveCount(3);
    await page.waitForTimeout(1680);
    await expect(page.locator("#awardArt video")).toHaveCount(0);
    expect(movies).toEqual([]);
    await page.keyboard.press("2");
    await expect(page.locator(".spinning")).toHaveCount(2);
  }
});

test("16Gレバーで練習曲を開始し、最初の映像フレームが届くまで静止画を保持", async ({
  page,
}) => {
  let release!: () => void;
  const pending = new Promise<void>((done) => {
    release = done;
  });
  await page.route("**/assets/drum.mp4", async (route) => {
    await pending;
    await route.continue();
  });
  await page.goto("/");
  await forceDetails(page, "practice8", { game: "15", track: "drum" });
  await settle(page);
  await settle(page);
  const film = page.locator(".lcd > video");
  await expect(film).toBeHidden();
  await page.reload();
  await expect(page.locator("main")).toHaveAttribute("data-music", "chance");
  await page.click("#lowerPanel");
  try {
    await expect(film).toHaveAttribute("data-waiting-frame", "");
    await expect(film).toHaveCSS("opacity", "0");
    await expect(page.locator(".spinning")).toHaveCount(0);
    await expect(page.locator("main")).toHaveAttribute(
      "data-music",
      "songDrum",
    );
  } finally {
    release();
  }
  await expect(film).toHaveCSS("opacity", "1");
  await expect(page.locator("#filmLine")).toContainText("刻むよっ");
  await page.click("#lowerPanel");
  await expect(page.locator(".spinning")).toHaveCount(3);
  for (const key of "123") await page.keyboard.press(key);
  await expect(film).toBeHidden();
  await page.click("#lowerPanel");
  await expect(film).toBeHidden();
  await expect(page.locator(".spinning")).toHaveCount(3);
});
