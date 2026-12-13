import type { Page } from "@playwright/test";
import { createSave, expect, test } from "./fixtures.ts";
import { forceNext, toggleAuto } from "./debug.ts";

async function stopBeforeCut(page: Page) {
  await page.click("#lowerPanel");
  await expect(page.locator(".spinning")).toHaveCount(3);
  await page.keyboard.press("1");
  await page.keyboard.press("2");
  await expect(page.locator(".scene-cut")).toHaveCount(0);
}

async function finishSpin(page: Page) {
  await stopBeforeCut(page);
  await page.keyboard.press("3");
}

async function fromGame(page: Page, games: number, flag: string) {
  await createSave(page);
  await page.evaluate(
    (seed) => {
      const key = "melslot.v1";
      const saved = JSON.parse(localStorage.getItem(key)!);
      saved.s.since = saved.s.games = seed.games;
      saved.debug.force = seed.flag;
      localStorage.setItem(key, JSON.stringify(saved));
    },
    { games, flag },
  );
  await page.reload();
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0.99;
  });
  const epoch = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: epoch });
  await page.clock.pauseAt(epoch + 60000);
  await page.goto("/");
});

test("移動は旧背景とゲーム数を保ったまま光が横切り、次のレバーで消える", async ({
  page,
}) => {
  await fromGame(page, 9, "common");
  await stopBeforeCut(page);
  await expect(page.locator("#stage")).toHaveText("放課後");
  await expect(page.locator("#count")).toHaveText("9 G");
  await page.keyboard.press("3");

  const outgoing = page.locator('.scene-cut[data-cut="place"]');
  await expect(outgoing).toHaveCSS("pointer-events", "none");
  await expect(outgoing).toHaveAttribute("aria-hidden", "true");
  await expect(outgoing.locator("[id],video,button")).toHaveCount(0);
  await expect(outgoing).toContainText("放課後");
  await expect(outgoing).toContainText("9 G");
  await expect(outgoing.locator(".scene-frame > :first-child")).toHaveCSS(
    "background-image",
    /night[.]jpg/,
  );
  await expect(page.locator("#backdrop")).toHaveCSS(
    "background-image",
    /arcade[.]jpg/,
  );
  await expect(page.locator("#stage")).toHaveText("ゲームセンター");
  await expect(page.locator("#count")).toHaveText("10 G");
  const clips = await outgoing.locator(".scene-frame").evaluate((el) => {
    const wipe = el.getAnimations()[0];
    wipe.pause();
    return [0, 205, 485].map((t) => {
      wipe.currentTime = t;
      return getComputedStyle(el).clipPath;
    });
  });
  expect(new Set(clips).size).toBe(3);
  await page.click("#lowerPanel");
  await expect(outgoing).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(3);
  for (const key of "123") await page.keyboard.press(key);
  await expect(page.locator(".scene-cut")).toHaveCount(0);
});

test("練習の寄り絵とタイトルは一度だけ。再開後と8G通過には出し直さない", async ({
  page,
}) => {
  await fromGame(page, 9, "practice16");
  await finishSpin(page);
  const card = page.locator('.scene-cut[data-cut="practice"] .practice-card');
  const badge = page.locator("#practiceResult");
  await expect(card).toHaveCount(1);
  await expect(badge).toContainText("練習開始！");
  await expect(badge).toHaveCSS("animation-name", "studio-title");
  expect(
    await card.evaluate(
      (el) => getComputedStyle(el, "::before").backgroundImage,
    ),
  ).toMatch(/practice[.]jpg/);
  await expect(page.locator(".scene-cut")).not.toHaveAttribute(
    "data-waiting",
    "",
  );
  await page.clock.runFor(1629);
  await expect(card).toHaveCount(1);
  await page.clock.runFor(1);
  await expect(card).toHaveCount(0);
  await expect(badge).toHaveCSS("animation-name", "none");
  await page.reload();
  await expect(page.locator(".scene-cut")).toHaveCount(0);
  for (let i = 0; i < 8; i++) await finishSpin(page);
  await expect(page.locator('.scene-cut[data-cut="next"]')).toHaveCount(1);
  await expect(card).toHaveCount(0);
  await expect(badge).toContainText("8G 通過");
  await expect(page.locator(".lcd")).toHaveCSS(
    "background-image",
    /frets[.]jpg/,
  );
  await page.click("#menu");
  await expect(page.locator(".scene-cut")).toHaveCount(0);
  await page.click("#ok");
  await expect(page.locator(".scene-cut")).toHaveCount(0);
});

test("CZ・AT・楽曲の予告は動画だけにつなぎ、スキップやメニューで旧画面を消す", async ({
  page,
}) => {
  for (const [flag, clip] of [
    ["cz", "session"],
    ["songDrum", "drum"],
    ["at", "live"],
  ]) {
    await fromGame(page, 2, flag);
    await finishSpin(page);
    const video = page.locator(".lcd > video");
    await expect(video).toBeVisible();
    await expect(video).toHaveAttribute("src", new RegExp(clip + "[.]mp4"));
    await expect(page.locator(".scene-cut")).toHaveAttribute(
      "data-cut",
      "film",
    );
    await expect(page.locator(".scene-frame")).toContainText("放課後");
    await expect(page.locator(".practice-card")).toHaveCount(0);
    await page.click(flag === "at" ? "#menu" : "#lowerPanel");
    await expect(video).toBeHidden();
    await expect(page.locator(".scene-cut")).toHaveCount(0);
    await page.evaluate(() => localStorage.clear());
    await page.reload();
  }
});

test("動画の自然終了は最終フレームを残して新ステージへ溶け込む", async ({
  page,
}) => {
  await fromGame(page, 2, "cz");
  await finishSpin(page);
  const video = page.locator(".lcd > video");
  await expect(page.locator(".scene-cut")).not.toHaveAttribute(
    "data-waiting",
    "",
  );
  await page.clock.runFor(235);
  await expect(page.locator(".scene-cut")).toHaveCount(0);
  await video.evaluate((el: HTMLVideoElement) => {
    el.currentTime = el.duration - 0.2;
  });
  await expect(video).toBeHidden();
  const frame = page.locator('.scene-cut[data-cut="end"] > canvas');
  await expect(frame).toHaveCount(1);
  await expect(page.locator("#stage")).toContainText("CZ");
  await expect(page.locator(".scene-cut")).not.toHaveAttribute(
    "data-waiting",
    "",
  );
  await page.clock.runFor(210);
  await expect(frame).toHaveCount(0);
});

test("軽量・演出オフ・端末の動き抑制時は旧画面を残さない", async ({ page }) => {
  for (const setting of ["off", "major", "all"]) {
    if (setting === "all") await page.emulateMedia({ reducedMotion: "reduce" });
    await page.click("#menu");
    await page.selectOption("#moviesMode", setting);
    await page.click("#ok");
    await fromGame(page, 9, "common");
    await finishSpin(page);
    await expect(page.locator("#stage")).toHaveText("ゲームセンター");
    await expect(page.locator(".scene-cut")).toHaveCount(0);
  }
});

test("オート中の場面変更にカットインを挟まない", async ({ page }) => {
  await forceNext(page, "practice8");
  await toggleAuto(page);
  await page.clock.runFor(1200);
  await expect(page.locator("main")).toHaveAttribute("data-zone", "chance");
  await expect(page.locator(".scene-cut")).toHaveCount(0);
  await toggleAuto(page);
});

test("次の絵が届く前は光もタイトルも動かず、旧画面から一緒に開く", async ({
  page,
}) => {
  await fromGame(page, 2, "practice8");
  let deliver!: () => void;
  const pending = new Promise<void>((resolve) => {
    deliver = resolve;
  });
  await page.route("**/assets/practice.jpg", async (route) => {
    await pending;
    await route.continue();
  });
  const old = page.locator(".scene-frame");
  const badge = page.locator("#practiceResult");
  try {
    await finishSpin(page);
    await expect(old).toContainText("放課後");
    await expect(old).toHaveCSS("animation-play-state", "paused");
    await expect(badge).toHaveCSS("animation-play-state", "paused");
    await page.clock.runFor(720);
    await expect(page.locator(".scene-cut")).toHaveAttribute(
      "data-waiting",
      "",
    );
    expect(
      await page
        .locator(".scene-cut")
        .evaluate((el) => getComputedStyle(el, "::after").animationPlayState),
    ).toBe("paused");
  } finally {
    deliver();
  }
  await expect(old).toHaveCSS("animation-play-state", "running");
  await expect(badge).toHaveCSS("animation-play-state", "running");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(old).toHaveCount(0);
  await expect(badge).toContainText("練習開始！");
});
