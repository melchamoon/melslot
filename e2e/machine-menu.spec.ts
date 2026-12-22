import { acceptAward } from "./award-controls.ts";
import { choose, chosen, forceNext, openDebug, toggleAuto } from "./debug.ts";
import { test, expect } from "./fixtures.ts";
test("設定内で各20コマの配列を表示し、動画ボタンから1回だけ予約", async ({
  page,
}, info) => {
  const now = Date.now();
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  await page.goto("/");
  await forceNext(page, "melon");
  await page.click("#menu");
  const panel = page.locator("#panel");
  const tabs = panel.getByRole("tablist").getByRole("tab");
  await expect(tabs).toHaveText([
    "設定",
    "遊び方",
    "配列",
    "配当表",
    "クレジット",
  ]);
  await expect(panel.getByRole("tab", { selected: true })).toHaveText("設定");
  await expect(panel.getByRole("tabpanel")).toHaveAccessibleName("設定");
  await expect(panel.getByRole("button", { name: /戻る/ })).toHaveCount(0);
  const bounds = await panel.boundingBox();
  await page.screenshot({
    path: "test-results/" + info.project.name + "/machine.png",
  });
  await page.click("#stripGuide");
  expect(await panel.boundingBox()).toEqual(bounds);
  await expect(page.locator(".strip-layout img")).toHaveCount(60);
  const emblems = page.locator('.strip-layout img[alt^="セッション柄"]');
  await expect(emblems).toHaveCount(7);
  await expect(emblems.first()).toHaveAttribute("src", /reels\/bloom[.]png$/);
  await expect(emblems.first()).toHaveJSProperty("naturalWidth", 512);
  await expect(page.locator(".centerCell")).toHaveCount(3);
  await page.screenshot({
    path: "test-results/" + info.project.name + "/strips.png",
  });
  await expect(page.locator('[data-draw="flag:melon"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.keyboard.press("ArrowLeft");
  await expect(panel.getByRole("tab", { selected: true })).toHaveText("遊び方");
  await expect(page.locator("#howtoTab")).toBeFocused();
  const guide = panel.getByRole("tabpanel", { name: "遊び方" });
  const pictures = guide.locator("figure img");
  await expect(pictures).toHaveCount(12);
  await pictures.evaluateAll((images: HTMLImageElement[]) =>
    Promise.all(images.map((img) => img.decode())),
  );
  await expect(guide.locator(".flow-arrow").first()).toBeVisible();
  await expect(guide.locator(".flow-normal figcaption")).toHaveText([
    "秘密の特訓場期待度アップ",
    "夜の公園期待度アップ",
  ]);
  await expect(guide.locator(".flow-rush figcaption")).toHaveText([
    "ライブRUSH 20G",
    "ギターRUSH 50G",
    "ドラムRUSH 50G",
    "アンコールRUSH 10G",
  ]);
  await expect(
    guide.locator("figure").filter({ hasText: "超上乗せステージ DUAL DRIVE" }),
  ).toContainText("？？？");
  await expect(guide).not.toContainText(
    /LIVE JUDGE|ST|駆け抜け|失敗|レバーで回転|和楽器セッション/,
  );
  await page.keyboard.press("Home");
  await expect(panel.getByRole("tabpanel")).toHaveAccessibleName("設定");
  await expect(page.locator("#music")).toBeInViewport();
  await page.keyboard.press("End");
  await expect(panel.getByRole("tabpanel")).toHaveAccessibleName("クレジット");
  expect(await panel.boundingBox()).toEqual(bounds);
  await page.click("#ok");
  await forceNext(page, "legend");
  await expect(panel).not.toBeVisible();
  await expect(page.locator("#queued")).toContainText("DUAL DRIVE");
  await page.reload();
  await page.click("#lowerPanel");
  await expect(page.locator("#queued")).toBeEmpty();
  await page.keyboard.press("2");
  await page.click("#menu");
  await expect(panel.getByRole("tab", { selected: true })).toHaveText("設定");
  await expect(page.locator('[data-draw][aria-pressed="true"]')).toHaveCount(0);
  await page.click("#stripGuide");
  await expect(page.locator(".centerCell")).toHaveCount(1);
  const source = await page
    .locator(".reel")
    .nth(1)
    .locator("img")
    .nth(1)
    .getAttribute("src");
  await expect(page.locator(".centerCell img")).toHaveAttribute("src", source!);
  await page.keyboard.press("Escape");
  await page.keyboard.press("1");
  await page.keyboard.press("3");
  await expect(page.locator("#suspense")).toBeVisible();
  await expect(page.locator(".lcd>video")).toBeHidden();
  await acceptAward(page, "paused");
  await expect(page.locator("#awardArt")).toHaveAttribute(
    "data-kind",
    "legend",
  );
  // The confirmation has no DUAL spoiler, even after the film delay.
  await page.clock.runFor(1500);
  await expect(page.locator("#awardArt video, #driveStage video")).toHaveCount(
    0,
  );
  await expect(page.locator("#stage")).toHaveText("ボーナス");
  for (let i = 0; i < 3; i++) await page.click("#lowerPanel");
  await expect(page.locator("#awardArt[data-confirmed]")).toBeVisible();
  await page.click("#lowerPanel");
  await page.clock.runFor(1500);
  await expect(page.locator("#judgeView")).toHaveAttribute("data-step", "live");
  for (let i = 0; i < 3; i++) await page.click("#lowerPanel");
  await expect(page.locator("#judgeView")).toHaveAttribute(
    "data-step",
    "ready",
  );
  await expect(page.locator("#driveEntry")).toHaveCount(0);
  await expect(page.locator(".faceplate")).toHaveCSS("filter", "none");
  await page.click("#lowerPanel");
  await expect(page.locator("#lowerPanel")).toBeDisabled();
  const lamps = page.locator(".faceplate, .stops, .diamonds");
  expect(
    await lamps.evaluateAll((nodes) =>
      nodes.map((node) => {
        const style = getComputedStyle(node);
        return [style.filter, style.animationName];
      }),
    ),
  ).toEqual(Array.from({ length: 3 }, () => ["brightness(0.12)", "none"]));
  await expect(page.locator("#reels")).toHaveCSS("filter", "none");
  const symbols = page.locator("#reels .cell:nth-child(-n + 3)");
  await expect(symbols).toHaveCount(9);
  const styles = () =>
    symbols.evaluateAll((cells) =>
      cells.map((cell) => {
        const style = getComputedStyle(cell);
        return [style.animationName, style.filter];
      }),
    );
  const dark = Array.from({ length: 9 }, () => ["none", "brightness(0.12)"]);
  expect(await styles()).toEqual(dark);
  await page.clock.runFor(500);
  await expect(page.locator("#stage")).toHaveText("DUAL DRIVE");
  await expect(page.locator("#awardArt")).toBeHidden();
  const films = page.locator(".lcd video:not([hidden])");
  await expect(
    page.locator("#driveStage canvas[data-scene=drive]"),
  ).toBeVisible();
  await expect(page.locator("#driveEntry strong")).toHaveText("DUAL DRIVE");
  await page.clock.runFor(2399);
  await expect(page.locator("#driveEntry")).toHaveCSS(
    "background-color",
    "rgb(0, 0, 0)",
  );
  await expect(page.locator("#driveEntry strong")).toBeHidden();
  expect(await styles()).toEqual(dark);
  for (const selector of [".faceplate", ".stops", ".diamonds"])
    await expect(page.locator(selector)).toHaveAttribute("data-lamp-off", "");
  await expect(page.locator(".light-guide")).toHaveCount(0);
  await page.clock.runFor(1);
  await expect(page.locator("#driveEntry strong")).toBeVisible();
  await expect(page.locator(".faceplate")).toHaveCSS("filter", "none");
  const symbolFlash = await symbols.evaluateAll((cells) => {
    const motions = cells.map((cell) => cell.getAnimations()[0]);
    const timings = motions.map((motion) => motion.effect!.getTiming());
    const frames = [1, 1000 / 24 + 1, 1000 / 12 + 1].map((time) => {
      for (const motion of motions) {
        motion.pause();
        motion.currentTime = time;
      }
      return cells.map((cell) => getComputedStyle(cell).filter);
    });
    return { timings, frames };
  });
  const odd = Array.from({ length: 9 }, (_, i) =>
    i % 2 ? "brightness(0.12)" : "brightness(1)",
  );
  const even = Array.from({ length: 9 }, (_, i) =>
    i % 2 ? "brightness(1)" : "brightness(0.12)",
  );
  expect(symbolFlash.frames).toEqual([odd, even, odd]);
  for (const [i, timing] of symbolFlash.timings.entries()) {
    expect(Number(timing.duration)).toBeCloseTo(1000 / 12, 2);
    expect(timing.delay).toBeCloseTo(i % 2 ? -1000 / 24 : 0, 2);
  }
  await expect(page.locator(".light-guide")).toHaveCount(0);
  await expect(page.locator("#driveEntry strong")).toHaveCSS(
    "animation-name",
    "drive-strike",
  );
  await expect(page.locator("#driveTotal")).toBeHidden();
  await page.keyboard.press("Space");
  await page.keyboard.press("1");
  await page.clock.runFor(2599);
  await expect(page.locator(".spinning, .stops button:enabled")).toHaveCount(0);
  await expect(page.locator("#lowerPanel")).toBeDisabled();
  await page.clock.runFor(1);
  await expect(page.locator("#driveEntry, .light-guide")).toHaveCount(0);
  expect(await styles()).toEqual(
    Array.from({ length: 9 }, () => ["none", "none"]),
  );
  await expect(page.locator(".faceplate")).toHaveCSS("filter", "none");
  for (const selector of [".stops", ".diamonds"])
    await expect(page.locator(selector)).toHaveCSS("filter", "none");
  await expect(page.locator(".spinning")).toHaveCount(0);
  await expect(page.locator("#driveTotal")).toBeVisible();
  await expect(films).toHaveCount(0);
  await page.click("#lowerPanel");
  await expect(films).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(3);
});
test("下部で速度を切り替え、設定を復元して32倍速で10Gを消化する", async ({
  page,
}) => {
  await page.addInitScript(() => (Math.random = () => 0.94));
  await page.goto("/");
  await page.click("#menu");
  await page.click("#ok");
  await openDebug(page, "role");
  const speed = page.locator("#autoSpeedStep");
  for (const n of [2, 4, 8, 16, 32, 1]) {
    await speed.click();
    await expect(speed).toContainText("×" + n);
    await expect(chosen(page, "autoSpeed")).toHaveValue(String(n));
    await expect(page.locator("#tab-role")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(page.locator("#auto")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  }
  await openDebug(page, "run");
  await choose(page, "autoSpeed", 16);
  await expect(speed).toContainText("×16");
  await choose(page, "autoLimit", 10);
  await openDebug(page, "role");
  await speed.click();
  await expect(speed).toContainText("×32");
  await page.reload();
  await toggleAuto(page);
  await expect(speed).toContainText("×32");
  await expect(page.locator("#games")).toHaveText("10", { timeout: 8000 });
  await page.waitForTimeout(600);
  await expect(page.locator("#games")).toHaveText("10");
  await expect(page.locator("#auto")).toHaveAttribute("aria-pressed", "false");
  await openDebug(page, "run");
  await expect(chosen(page, "autoSpeed")).toHaveValue("32");
  await expect(chosen(page, "autoLimit")).toHaveValue("10");
});

test("オート運転中もほかのタブの下部ボタンから速度を変更できる", async ({
  page,
}) => {
  await page.addInitScript(() => (Math.random = () => 0.94));
  const now = Date.now();
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60_000);
  await page.goto("/");
  await toggleAuto(page);
  await openDebug(page, "role");
  for (const n of [2, 4, 8, 16, 32]) {
    await page.click("#autoSpeedStep");
    await expect(page.locator("#autoSpeedStep")).toContainText("×" + n);
    await expect(page.locator("#auto")).toHaveAttribute("aria-pressed", "true");
  }
  await page.clock.fastForward(10);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await toggleAuto(page);
  await expect(page.locator("#auto")).toHaveAttribute("aria-pressed", "false");
});
