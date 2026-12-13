import { forceNext } from "./debug.ts";
import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures.ts";
const key = "melslot.v1";
async function play(page: Page, flag: string, movies = "all") {
  await page.click("#menu");
  await page.selectOption("#moviesMode", movies);
  await page.click("#ok");
  await forceNext(page, flag);
  await page.click("#lowerPanel");
}
async function finish(page: Page) {
  for (const n of "321") await page.keyboard.press(n);
}
async function shot(page: Page, project: { name: string }, name: string) {
  await page.screenshot({
    path: "test-results/" + project.name + "/" + name + ".png",
  });
}
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0.984;
  });
  await page.goto("/");
});
test("次回レバー予告の途中で再入力しても抽選は一度だけ。停止は通常回転から", async ({
  page,
}) => {
  await play(page, "reverse");
  await finish(page);
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
  await expect(page.locator("#pay")).toHaveText("1");
  await expect(page.locator("#coins")).toHaveText("498");
  await expect(page.locator("#suspense")).toBeVisible();
  await page.keyboard.press("Space");
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "wait",
  );
  await expect(page.locator("#reels")).toHaveAttribute("aria-busy", "true");
  await page.keyboard.press("Space");
  await expect(page.locator(".light-guide")).toBeVisible();
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await page.reload();
  await expect(page.locator("#games")).toHaveText("1");
  await expect(page.locator("#coins")).toHaveText("495");
  await finish(page);
  await expect(page.locator("#count")).toHaveText("残り 7 G");
});
test("楽屋ステージで右下がりベルの払出と停止位置を復元", async ({
  page,
}, info) => {
  await play(page, "boost");
  await finish(page);
  await expect(page.locator("#boost")).toHaveCount(0);
  await play(page, "miss");
  await finish(page);
  await play(page, "common");
  await expect(page.locator("main")).toHaveAttribute(
    "data-location",
    "green-room",
  );
  await finish(page);
  await page.reload();
  await expect(page.locator("#stage")).toHaveText("楽屋ステージ");
  await expect(page.locator(".hit-lit")).toHaveCount(3);
  await expect(page.locator("#pay")).toHaveText("15");
  for (let i = 0; i < 3; i++)
    await expect(
      page.locator(".reel").nth(i).locator("img").nth(i),
    ).toHaveAttribute("src", /bell\.png$/);
  await expect(page.locator(".hit-lit img")).toHaveCount(3);
  await expect(page.locator("#event")).not.toContainText("ベル");
  await shot(page, info.project, "slope");
  await page.click("#lowerPanel");
  await expect(page.locator(".hit-lit")).toHaveCount(0);
});
test("リールロックが停止ごとに昇格し、再読込後も第3停止の煽りを経て次のレバーで開幕", async ({
  page,
}, info) => {
  await play(page, "lock");
  await expect(page.locator("#lock")).toContainText("LOCK 1");
  await page.keyboard.press("1");
  await expect(page.locator("#lock")).toContainText("LOCK 2");
  await page.keyboard.press("3");
  await expect(page.locator("#lock")).toHaveText("FREEZE!!");
  await page.reload();
  await expect(page.locator("#lock")).toHaveText("FREEZE!!");
  await shot(page, info.project, "freeze");
  await page.keyboard.press("2");
  await expect(page.locator("#lock")).toBeHidden();
  await expect(page.locator("#at")).toHaveText("0");
  await expect(page.locator("#suspense")).toBeVisible();
  await expect(page.locator(".lcd>video")).toBeHidden();
  await page.click("#lowerPanel");
  await expect(page.locator("#reels")).toHaveAttribute("aria-busy", "true");
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator("#at")).toHaveText("1");
  await expect(page.locator("#awardArt")).toBeVisible();
  await expect(page.locator("#stage")).toHaveText("プロローグBONUS");
  expect(
    await page.evaluate(
      (k) => JSON.parse(localStorage.getItem(k)!).s.forced,
      key,
    ),
  ).toEqual(1);
});
test("演出オフとモーション抑制は景品や遊技の進行に影響しない", async ({
  page,
}) => {
  await play(page, "lock", "off");
  await expect(page.locator("#lock")).toBeHidden();
  await finish(page);
  await expect(page.locator(".lcd>video")).toBeHidden();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await play(page, "reverse");
  await finish(page);
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
  await expect(page.locator("#reels img")).toHaveCount(12);
  // The forced CZ ends the prologue on its first actual game. The result
  // carries the question until the following lever reveals that CZ.
  await expect(page.locator("#suspense")).toBeHidden();
  await expect(page.locator("#bonusResult")).toContainText("まだ続く…!?");
  await expect(page.locator(".lcd>video")).toBeHidden();
  await page.click("#lowerPanel");
  await expect(page.locator("#bonusResult")).toBeHidden();
  await expect(page.locator("#count")).toHaveText("残り 8 G");
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(3);
});
