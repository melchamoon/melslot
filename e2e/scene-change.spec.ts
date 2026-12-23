import { observeTakes, playLog, readyTakes } from "./takes.ts";
import { finishReveal } from "./award-controls.ts";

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
      const key = "melslot.v3";
      const saved = JSON.parse(window.testSave.getItem(key)!);
      saved.s.since = saved.s.games = seed.games;
      saved.s.daily = {
        place: "night",
        remaining: seed.flag === "common" ? 1 : 40,
        pending: false,
      };
      saved.debug.force = seed.flag;
      saved.s.coins = seed.coins;
      window.testSave.setItem(key, JSON.stringify(saved));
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

test("精算後は旧背景を保ち、次のレバーでページをめくり、第1停止で早送りする", async ({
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
    /daily-school[.]jpg/,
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
    /daily-school[.]jpg/,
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
  await expect(outgoing).toHaveAttribute("data-finishing", "");
  await page.clock.fastForward(150);
  await expect(outgoing).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(2);
  for (const key of "23") await page.keyboard.press(key);
  await expect(page.locator(".scene-cut")).toHaveCount(0);
});

test("日常のページめくり音は移動時だけ。停止と復元で再生し直さない", async ({
  page,
}) => {
  await observeTakes(page);
  await fromGame(page, 9, "common");
  await readyTakes(page);
  const turns = async () =>
    (await playLog(page)).filter((t) => t.key === "pageTurn");
  await finishSpin(page);
  expect(await turns()).toHaveLength(0);
  await page.keyboard.press("Space");
  await expect(
    page.locator('.scene-cut[data-wipe="page"]'),
  ).not.toHaveAttribute("data-waiting", "");
  await expect.poll(turns).toHaveLength(1);
  await page.keyboard.press("1");
  expect(await turns()).toHaveLength(1);
  await page.reload();
  await readyTakes(page);
  await expect(page.locator(".scene-cut")).toHaveCount(0);
  await page.keyboard.press("2");
  await page.keyboard.press("3");
  expect(await turns()).toHaveLength(0);
});

test("練習開始の題字は一度だけ。再開後と8G通過には出し直さない", async ({
  page,
}) => {
  await fromGame(page, 9, "practice16");
  await finishSpin(page);
  await expect(page.locator("#stage")).toHaveText("放課後");
  await expect(page.locator("main")).toHaveAttribute("data-music", "normal");
  await expect(page.locator("#practiceResult")).toBeHidden();
  await page.click("#menu");
  await page.click("#ok");
  await page.keyboard.press("b");
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "start",
  );
  await page.reload();
  await expect(page.locator("#stage")).toHaveText("放課後");
  await expect(page.locator(".scene-cut")).toHaveCount(0);
  await expect(page.locator("main")).toHaveAttribute("data-music", "normal");
  await page.click("#menu");
  await page.click("#ok");
  await page.click("#lowerPanel");
  await expect(page.locator("main")).toHaveAttribute("data-music", "chance");
  const cut = page.locator('.scene-cut[data-cut="practice"]');
  const card = page.locator('.title-card[data-title="practice"]');
  const badge = page.locator("#practiceResult");
  await expect(cut).toHaveCount(1);
  await expect(cut).not.toHaveAttribute("data-waiting", "");
  await expect(card.locator("em")).toHaveText("ドラム練習");
  await expect(card.locator("strong")).toHaveText("練習開始！");
  await expect(badge).toBeHidden();
  // The title stays over the new picture after the old one has faded.
  await page.clock.runFor(420);
  await expect(cut).toHaveCount(0);
  await page.clock.runFor(1269);
  await expect(card).toHaveCount(1);
  await page.clock.runFor(1);
  await expect(card).toHaveCount(0);
  await expect(badge).toBeHidden();
  await page.reload();
  await expect(page.locator(".scene-cut, .title-card")).toHaveCount(0);
  await expect(badge).toBeHidden();
  await expect(page.locator(".spinning")).toHaveCount(3);
  for (const key of "123") await page.keyboard.press(key);
  for (let i = 1; i < 7; i++) await finishSpin(page);
  await expect(page.locator("main")).toHaveAttribute("data-practice", "8");
  await page.click("#lowerPanel");
  await expect(page.locator('.scene-cut[data-cut="next"]')).toHaveCount(1);
  // Passing the 8G song directly is not a failure. No close-up follows it.
  await expect(page.locator(".title-card, .st-last-cut")).toHaveCount(0);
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
    await page.keyboard.press("Escape");
    await page.keyboard.press("b");
    await page.keyboard.press("1");
    await page.reload();
    await expect(page.locator("#suspense")).toBeVisible();
    await expect(page.locator("#stage")).toHaveText("放課後");
    await expect(page.locator("#lowerPanel")).toHaveAttribute(
      "data-action",
      "start",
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
    page.evaluate(
      () => JSON.parse(window.testSave.getItem("melslot.v3")!).s.spin,
    );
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
  await expect(page.locator("#suspense")).toBeHidden();
  await expect(page.locator("#stage")).toContainText("セッション");
  await expect(page.locator("main")).toHaveAttribute("data-music", "cz");
  await expect(
    page
      .locator("#recap,#failure,.light-guide,.scene-cut")
      .filter({ visible: true }),
  ).toHaveCount(0);
  await page.click("#lowerPanel");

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
  await expect(page.locator("#count")).toHaveText("残り 8 G");
  await expect(page.locator(".performance [data-current]")).toHaveText(
    "ドラム",
  );
  await page.keyboard.press("2");
  await expect(page.locator(".spinning")).toHaveCount(2);
});

test("課題曲の予告はレバーで演奏画に切り替わり、液晶タップは曲紹介だけを閉じる", async ({
  page,
}) => {
  await fromGame(page, 2, "songDrum");
  await finishSpin(page);
  const title = page.locator(".lcd > .challenge-intro");
  await expect(title).toHaveCount(0);
  await expect(page.locator("#stage")).toHaveText("放課後");
  await page.click("#lowerPanel");
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(title.locator("b")).toHaveText("星屑スネア");
  await expect(page.locator(".lcd > video")).toBeHidden();
  await expect(page.locator('.scene-cut[data-cut="return"]')).toHaveCount(1);
  await title.click();
  await expect(title).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator(".challenge-stage")).toHaveAttribute(
    "data-cut",
    "drum",
  );
});

test("曲紹介の自然終了後も同じ演奏画を保ち、第1停止で次のカットに進む", async ({
  page,
}) => {
  await fromGame(page, 2, "songDrum");
  await finishSpin(page);
  await page.click("#lowerPanel");
  const title = page.locator(".lcd > .challenge-intro");
  const stage = page.locator(".challenge-stage");
  await expect(title).toBeVisible();
  await expect(stage).toHaveAttribute("data-beat", "0");
  await page.clock.runFor(1899);
  await expect(title).toBeVisible();
  await page.clock.runFor(1);
  await expect(title).toHaveCount(0);
  await expect(stage).toHaveAttribute("data-beat", "0");
  await expect(page.locator(".scene-cut")).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await page.keyboard.press("1");
  await expect(stage).toHaveAttribute("data-beat", "1");
});

test("オート中の場面変更にカットインを挟まない", async ({ page }) => {
  await forceNext(page, "practice8");
  await toggleAuto(page);
  await page.clock.runFor(1200);
  await expect(page.locator("main")).toHaveAttribute("data-zone", "chance");
  await expect(page.locator(".scene-cut")).toHaveCount(0);
  await toggleAuto(page);
});

test("次の絵が届く前は光を止めて題字も出さず、旧画面から一緒に開く", async ({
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
  const title = page.locator('.title-card[data-title="practice"]');
  try {
    await finishSpin(page);
    await page.click("#lowerPanel");
    await expect(old).toContainText("放課後");
    await expect(old).toHaveCSS("animation-play-state", "paused");
    await page.clock.runFor(720);
    await expect(title).toHaveCount(0);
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
  await expect(title).toHaveCount(1);
  await page.keyboard.press("1");
  await expect(old).toHaveCount(0);
  await expect(title).toHaveCount(0);
});
