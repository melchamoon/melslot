import { finishReveal } from "./award-controls.ts";
import { freezeHold } from "./reveal-times.ts";
import type { Page } from "@playwright/test";
import { createSave, expect, test } from "./fixtures.ts";
import { forceNext, forceDetails, toggleAuto } from "./debug.ts";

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

async function fromGame(page: Page, games: number, flag: string, coins = 500) {
  await createSave(page);
  await page.evaluate(
    (seed) => {
      const key = "melslot.v2";
      const saved = JSON.parse(localStorage.getItem(key)!);
      saved.s.since = saved.s.games = seed.games;
      saved.debug.force = seed.flag;
      saved.s.coins = seed.coins;
      localStorage.setItem(key, JSON.stringify(saved));
    },
    { games, flag, coins },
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

test("精算後は旧背景を保ち、次のレバーで光が横切り、第1停止で消える", async ({
  page,
}) => {
  await fromGame(page, 9, "common");
  await stopBeforeCut(page);
  await expect(page.locator("#stage")).toHaveText("放課後");
  await expect(page.locator("#count")).toHaveText("10 G");
  await page.keyboard.press("3");

  await expect(page.locator("#games")).toHaveText("10");
  await expect(page.locator("#count")).toHaveText("10 G");
  await expect(page.locator("#stage")).toHaveText("放課後");
  await expect(page.locator("#backdrop")).toHaveCSS(
    "background-image",
    /night[.]jpg/,
  );
  await expect(page.locator(".scene-cut")).toHaveCount(0);
  await page.click("#lowerPanel");
  const outgoing = page.locator('.scene-cut[data-cut="place"]');
  await expect(outgoing).toHaveCSS("pointer-events", "none");
  await expect(outgoing).toHaveAttribute("aria-hidden", "true");
  await expect(outgoing.locator("[id],video,button")).toHaveCount(0);
  await expect(outgoing).toContainText("放課後");
  await expect(outgoing).toContainText("10 G");
  await expect(outgoing.locator(".scene-frame > :first-child")).toHaveCSS(
    "background-image",
    /night[.]jpg/,
  );
  await expect(page.locator("#backdrop")).toHaveCSS(
    "background-image",
    /arcade[.]jpg/,
  );
  await expect(page.locator("#stage")).toHaveText("ゲームセンター");
  await expect(page.locator("#count")).toHaveText("11 G");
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
  await expect(page.locator(".spinning")).toHaveCount(2);
  for (const key of "23") await page.keyboard.press(key);
  await expect(page.locator(".scene-cut")).toHaveCount(0);
});

test("練習の寄り絵とタイトルは一度だけ。再開後と8G通過には出し直さない", async ({
  page,
}) => {
  await fromGame(page, 9, "practice16");
  await finishSpin(page);
  await expect(page.locator("#stage")).toHaveText("放課後");
  await expect(page.locator("main")).toHaveAttribute("data-music", "normal");
  await expect(page.locator("#practiceResult")).toBeHidden();
  await page.click("#menu");
  await page.check("#manualBet");
  await page.click("#ok");
  await page.click("#lowerPanel");
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "lever",
  );
  await page.reload();
  await expect(page.locator("#stage")).toHaveText("放課後");
  await expect(page.locator(".scene-cut")).toHaveCount(0);
  await expect(page.locator("main")).toHaveAttribute("data-music", "normal");
  await page.click("#menu");
  await page.uncheck("#manualBet");
  await page.click("#ok");
  await page.click("#lowerPanel");
  await expect(page.locator("main")).toHaveAttribute("data-music", "chance");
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
  await expect(page.locator(".spinning")).toHaveCount(3);
  for (const key of "123") await page.keyboard.press(key);
  for (let i = 1; i < 7; i++) await finishSpin(page);
  await expect(page.locator("main")).toHaveAttribute("data-practice", "8");
  await page.click("#lowerPanel");
  await expect(page.locator('.scene-cut[data-cut="next"]')).toHaveCount(1);
  await expect(card).toHaveCount(0);
  await expect(badge).toHaveText("練習続行！");
  await expect(badge.locator("span")).toBeHidden();
  await expect(page.locator(".lcd")).toHaveCSS(
    "background-image",
    /frets[.]jpg/,
  );
  await page.click("#menu");
  await expect(page.locator(".scene-cut")).toHaveCount(0);
  await page.click("#ok");
  await expect(page.locator(".scene-cut")).toHaveCount(0);
});

for (const [flag, clip, stage] of [
  ["cz", "session", "セッション"],
  ["at", "live", "プロローグ"],
] as const) {
  test(`${stage}の煽り中は前の場所と履歴を維持し、次レバーで当選を開く`, async ({
    page,
  }) => {
    await fromGame(page, 2, flag);
    await finishSpin(page);
    const video = page.locator(".lcd > video");
    await expect(video).toBeHidden();
    await expect(page.locator("#suspense")).toBeVisible();
    await expect(page.locator("#stage")).toHaveText("放課後");
    await expect(page.locator("#games")).toHaveText("3");
    await expect(page.locator("#count")).toHaveText("3 G");
    await expect(page.locator("#at")).toHaveText("0");
    await expect(page.locator("main")).toHaveAttribute("data-music", "normal");
    await expect(page.locator(".scene-cut,.light-guide")).toHaveCount(0);
    await page.click("#data");
    await expect(page.locator("#history")).toContainText(
      "まだ当選履歴はありません",
    );
    await page.keyboard.press("Escape");
    await page.click("#menu");
    await expect(page.locator("#story > b")).toHaveCount(0);
    await page.check("#manualBet");
    await page.click("#story");
    await page.click("#theater");
    const entry = page.locator('.movie[data-clip="' + clip + '"]');
    await expect(entry).toBeDisabled();
    await page.keyboard.press("Escape");
    await page.click("#lowerPanel");
    await page.keyboard.press("1");
    await page.reload();
    await expect(page.locator("#suspense")).toBeVisible();
    await expect(page.locator("#stage")).toHaveText("放課後");
    await expect(page.locator("#lowerPanel")).toHaveAttribute(
      "data-action",
      "lever",
    );
    await page.click("#lowerPanel");
    await expect(page.locator("#reels")).toHaveAttribute("aria-busy", "true");
    await expect(page.locator("#suspense")).toBeHidden();
    await expect(page.locator("#stage")).toHaveText("放課後");
    await expect(page.locator("#stage")).toBeHidden();
    await expect(page.locator("#awardArt")).toBeHidden();
    await finishReveal(page, "paused");
    await expect(page.locator("#suspense")).toBeHidden();
    await expect(page.locator("#awardArt")).toHaveAttribute(
      "data-award-clip",
      clip,
    );
    await expect(page.locator(".spinning")).toHaveCount(3);
    await expect(page.locator("#stage")).toContainText(stage);
    await expect(page.locator("#at")).toHaveText(flag === "at" ? "1" : "0");
    await expect(page.locator(".scene-cut,.light-guide")).toHaveCount(0);
    await page.click("#menu");
    await expect(page.locator("#story > b")).toHaveText("未読");
    await page.click("#story");
    await page.click("#theater");
    await expect(entry).toBeEnabled();
  });
}

test("貸出と再読込を挟んでも当選を先取りせず、逆回転から同じ抽選に復帰する", async ({
  page,
}) => {
  await fromGame(page, 2, "judge", 3);
  await finishSpin(page);
  await expect(page.locator("#borrow")).toBeVisible();
  await expect(page.locator("#hits")).toHaveText("0");
  await page.click("#borrow");
  await page.reload();
  await expect(page.locator("#coins")).toHaveText("500");
  await expect(page.locator("#suspense")).toBeVisible();
  await expect(page.locator("#stage")).toHaveText("放課後");
  await expect(page.locator("#hits")).toHaveText("0");
  await expect(page.locator("#awardArt")).toBeHidden();
  await page.click("#lowerPanel");
  await page.clock.runFor(2000);
  await expect(page.locator(".light-guide")).toHaveCount(1);
  const snapshot = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("melslot.v2")!).s.spin);
  const spin = await snapshot();
  expect(spin.verdict).toMatchObject({ won: true, kind: "judge" });
  await page.reload();
  await expect(page.locator(".light-guide")).toHaveCount(0);
  await expect(page.locator("#hits")).toHaveText("1");
  await expect(page.locator("#awardArt")).toBeVisible();
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator("#coins")).toHaveText("497");
  expect(await snapshot()).toEqual(spin);
  await page.keyboard.press("1");
  await expect(page.locator(".spinning")).toHaveCount(2);
});

test("CZ最終Gの失敗も次レバーまで伏せ、失敗絵と本回転は同時に始まる", async ({
  page,
}) => {
  await forceDetails(page, "cz", { result: "fail" });
  await page.click("#lowerPanel");
  for (const key of "123") await page.keyboard.press(key);
  await page.reload();
  await expect(page.locator("#suspense")).toBeVisible();
  await expect(page.locator("#stage")).toContainText("セッション");
  await expect(page.locator("main")).toHaveAttribute("data-music", "cz");
  await expect(
    page
      .locator("#recap,#failure,.light-guide,.scene-cut")
      .filter({ visible: true }),
  ).toHaveCount(0);
  await page.click("#lowerPanel");
  // The last game always freezes and keeps the failure until it ends.
  await expect(page.locator(".frame")).toHaveAttribute("data-reveal", "freeze");
  await expect(page.locator("#failure")).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(0);
  await page.clock.runFor(freezeHold);
  await expect(page.locator("#failure")).toContainText("セッション失敗");
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(
    page.locator(".frame[data-reveal],.light-guide,.scene-cut"),
  ).toHaveCount(0);
  await page.keyboard.press("1");
  await expect(page.locator("#failure")).toBeVisible();
  await expect(page.locator(".spinning")).toHaveCount(2);
  for (const key of "23") await page.keyboard.press(key);
  await expect(page.locator("#failure")).toBeVisible();
  await page.click("#lowerPanel");
  await expect(page.locator("#failure")).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator('.scene-cut[data-cut="return"]')).toHaveCount(1);
  await page.keyboard.press("2");
  await expect(page.locator(".scene-cut")).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(2);
});

test("突入札を出したまま3停止し、貸出後の有効レバーだけでセッションへ進む", async ({
  page,
}) => {
  await fromGame(page, 2, "cz", 6);
  await finishSpin(page);
  await forceNext(page, "miss");
  await page.click("#lowerPanel");
  await finishReveal(page, "paused");
  const card = page.locator('#awardArt[data-kind="cz"]');
  await expect(card).toBeVisible();
  for (const key of "123") await page.keyboard.press(key);
  await expect(page.locator("#borrow")).toBeVisible();
  await page.click("#borrow");
  await expect(card).toBeVisible();
  await expect(page.locator("main")).toHaveAttribute("data-music", "cz");
  await expect(page.locator("#coins")).toHaveText("500");
  await page.reload();
  await expect(card).toBeVisible();
  await expect(page.locator(".light-guide,.frame[data-reveal]")).toHaveCount(0);
  await expect(page.locator("#games")).toHaveText("4");
  await page.click("#lowerPanel");
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(card).toBeHidden();
  await expect(page.locator("#coins")).toHaveText("497");
  await expect(page.locator("#games")).toHaveText("4");
  await expect(page.locator("#phrase")).toHaveCount(0);
  await expect(page.locator("#count")).toHaveText("残り 7 G");
  await page.keyboard.press("2");
  await expect(page.locator(".spinning")).toHaveCount(2);
});

test("楽曲の予告はレバーの動画だけにつなぎ、スキップで旧画面を消す", async ({
  page,
}) => {
  await fromGame(page, 2, "songDrum");
  await finishSpin(page);
  const video = page.locator(".lcd > video");
  await expect(video).toBeHidden();
  await expect(page.locator("#stage")).toHaveText("放課後");
  await page.click("#lowerPanel");
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(video).toBeVisible();
  await expect(video).toHaveAttribute("src", /drum[.]mp4/);
  await expect(page.locator(".scene-cut")).toHaveAttribute("data-cut", "film");
  await expect(page.locator(".scene-frame")).toContainText("放課後");
  await expect(page.locator(".practice-card")).toHaveCount(0);
  await video.click();
  await expect(video).toBeHidden();
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator(".scene-cut")).toHaveCount(0);
});

test("動画の自然終了は最終フレームを残して新ステージへ溶け込む", async ({
  page,
}) => {
  await fromGame(page, 2, "songDrum");
  await finishSpin(page);
  await page.click("#lowerPanel");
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
  await expect(page.locator("#stage")).toContainText("星屑スネア");
  await expect(page.locator(".scene-cut")).not.toHaveAttribute(
    "data-waiting",
    "",
  );
  await page.clock.runFor(210);
  await expect(frame).toHaveCount(0);
});

test("軽量・演出オフ・端末の動き抑制時も場面はレバーで切り替え、カットインを省略", async ({
  page,
}) => {
  for (const setting of ["off", "major", "all"]) {
    if (setting === "all") await page.emulateMedia({ reducedMotion: "reduce" });
    await page.click("#menu");
    await page.selectOption("#moviesMode", setting);
    await page.click("#ok");
    await fromGame(page, 9, "common");
    await finishSpin(page);
    await expect(page.locator("#stage")).toHaveText("放課後");
    await page.click("#lowerPanel");
    await expect(page.locator("#stage")).toHaveText("ゲームセンター");
    await expect(page.locator(".scene-cut")).toHaveCount(0);
    for (const key of "123") await page.keyboard.press(key);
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
    await page.click("#lowerPanel");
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
