import type { Page } from "@playwright/test";
import { flags } from "../src/engine/rules.ts";
import { expect, test } from "./fixtures.ts";
import { observeTakes, playLog, readyTakes } from "./takes.ts";
import { choose, chosen, forceNext, openDebug, toggleAuto } from "./debug.ts";

const saved = (page: Page) =>
  page.evaluate(() => window.testSave.getItem("melslot.v3"));
test("PCは右側に9タブを常設し、全フラグをタイルに並べる。下段のボタンやキー入力が筐体と競合しない", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/");
  const tools = page.locator("#debugPanel");
  await expect(tools).toBeVisible();
  await expect(page.locator("#debugToggle")).toBeHidden();
  await expect(page.locator(".deck,#fast,#start")).toHaveCount(0);
  await expect(page.getByRole("tab")).toHaveCount(9);
  const values = await page
    .locator('[data-draw^="flag:"]')
    .evaluateAll((tiles) =>
      tiles.map((el) => el.getAttribute("data-draw")!.slice(5)),
    );
  expect(values.sort()).toEqual(Object.keys(flags).sort());
  await expect(page.locator('[data-draw^="scene:"]')).toHaveCount(28);
  await expect(page.locator("#debugQueue")).toHaveText("通常抽選");
  for (const [width, height] of [
    [1366, 768],
    [1024, 768],
    [1151, 1000],
    [1280, 800],
    [1920, 1080],
    [844, 390],
    [1440, 1000],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(tools).toBeVisible();
    const slot = await page.locator("main").boundingBox();
    const panel = await tools.boundingBox();
    if (!slot || !panel) throw Error("missing local controls");
    expect(slot.x + slot.width / 2).toBeCloseTo(width / 2, 0);
    expect(slot.width).toBeCloseTo(Math.min(width, height * 0.575), 0);
    expect(panel.x).toBeGreaterThan(slot.x + slot.width);
    expect(panel.x + panel.width).toBeLessThanOrEqual(width);
    expect(panel.y + panel.height).toBeLessThanOrEqual(height);
    expect(Math.abs(slot.y - panel.y)).toBeLessThan(1);
    expect(Math.abs(slot.height - panel.height)).toBeLessThan(1);
    for (const tab of await page.getByRole("tab").all()) {
      await tab.click();
      const overflow = await tools.evaluate((node) => {
        const pane = node.querySelector(".debug-pane:not([hidden])")!;
        return Math.max(
          ...[node, pane].map((el) => el.scrollWidth - el.clientWidth),
        );
      });
      expect(overflow, await tab.innerText()).toBeLessThanOrEqual(1);
    }
    await page.click("#tab-role");
  }
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.screenshot({
    path: "test-results/" + info.project.name + "/debug.png",
  });
  await page.locator("#tab-role").press("ArrowDown");
  await expect(page.locator("#tab-place")).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await page.keyboard.press("Space");
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "start",
  );
  await page.locator("#tab-place").press("End");
  await expect(page.locator("#debug-run")).toBeVisible();
  await page.locator("#tab-run").press("Home");
  await expect(page.locator("#debug-role")).toBeVisible();
  await forceNext(page, "cz");
  await expect(page.locator("#debugQueue")).toHaveText("セッション");
  await page.click("#cancelFlag");
  await expect(page.locator('[data-draw][aria-pressed="true"]')).toHaveCount(0);
  await expect(page.locator("#queued")).toBeEmpty();
  await expect(page.locator("#games")).toHaveText("0");
  await page.click("#menu");
  await expect(page.locator("#panel")).not.toContainText(
    /台設定|強制フラグ|オート/,
  );
});

test("小画面ではヘッダーから開き、Esc・画面の回転・予約後に筐体へ戻る", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await expect(page.locator("header #debugToggle")).toBeVisible();
  await expect(page.locator("#debugPanel")).toBeHidden();
  const slot = page.locator("main");
  const before = await slot.boundingBox();
  await openDebug(page, "run");
  expect(await slot.boundingBox()).toEqual(before);
  await expect(page.locator("#debugFast,#fast,#start")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.locator("#debugPanel")).toBeHidden();
  await forceNext(page, "cherry", 6);
  await expect(page.locator("#lowerPanel")).toBeFocused();
  await expect(page.locator("#debugPanel")).toBeHidden();
  await page.keyboard.press("Space");
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "stop",
  );
  await openDebug(page, "role");
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(page.locator("main")).toHaveJSProperty("inert", false);
  for (const [width, height] of [
    [1150, 1000],
    [1120, 1000],
    [720, 900],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(page.locator("#debugPanel")).toBeHidden();
    await expect(page.locator("#debugToggle")).toBeVisible();
    await openDebug(page);
    const rect = await slot.boundingBox();
    if (!rect) throw Error("missing cabinet");
    expect(rect.x + rect.width / 2).toBeCloseTo(width / 2, 0);
    await page.click("#debugClose");
    expect(await slot.boundingBox()).toEqual(rect);
  }
  await page
    .locator(".reel")
    .first()
    .evaluate((reel) => {
      // Start the normal game at index 6, stop on BAR at index 16.
      const spin = reel.querySelector(".strip")!.getAnimations()[0];
      spin.pause();
      spin.currentTime = 375;
    });
  for (let i = 0; i < 3; i++) await page.click("#lowerPanel");
  await expect(page.locator("#pay")).toHaveText("2");
  await page.reload();
  await openDebug(page, "run");
  await expect(chosen(page, "setting")).toHaveValue("6");
  await expect(page.locator('[data-draw][aria-pressed="true"]')).toHaveCount(0);
});

test.describe("全11演出を演出オフでも液晶で再生し、予約と遊技記録は変えない", () => {
  const names = [
    "drum",
    "guitar",
    "duo",
    "session",
    "high-session",
    "wa-session",
    "live",
    "finale",
    "stage-drum",
    "stage-guitar",
    "stage-duo",
  ];
  test.describe("通し再生", () => {
    test.skip(
      ({ browserName }) => browserName === "webkit",
      "WebKitは下の組で全演出を検査",
    );
    test("11演出を同じ台で確認", async ({ page }) => {
      await previewBatch(page, names);
    });
  });

  // WebKit on Linux can take more than a minute just to start and stop
  // all previews. Split them into independent batches.
  test.describe("WebKit", () => {
    test.skip(
      ({ browserName }) => browserName !== "webkit",
      "他のブラウザは全演出を通して検査",
    );
    const size = 6;
    for (let first = 0; first < names.length; first += size) {
      const batch = names.slice(first, first + size);
      test(
        first + 1 + "〜" + (first + batch.length) + "件目",
        async ({ page }) => {
          await previewBatch(page, batch);
        },
      );
    }
  });
});

async function previewBatch(page: Page, names: string[]) {
  test.setTimeout(65_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await test.step("初期状態からLIVE JUDGEを予約", async () => {
    await page.setViewportSize({ width: 1280, height: 820 });
    // Runs at real speed until a challenge card pauses it.
    await page.clock.install();
    await observeTakes(page);
    await page.goto("/");
    await readyTakes(page);
    await page.click("#menu");
    await page.click("#ok");
    await forceNext(page, "judge");
  });
  const before = await saved(page);
  expect(before).not.toBeNull();
  await openDebug(page, "films");
  await expect(page.locator("[data-preview]")).toHaveCount(11);
  await expect(page.locator("#queued")).toContainText("LIVE JUDGE");
  for (const name of names) {
    await test.step(
      name + " のポスターから再生、停止して遊技画面に復帰",
      async () => {
        await previewFilm(page, name);
        expect(await saved(page)).toBe(before);
        await expect(page.locator("#queued")).toContainText("LIVE JUDGE");
        expect(errors).toEqual([]);
      },
    );
  }
}

async function previewFilm(page: Page, name: string) {
  const film = page.locator(".lcd > video");
  const tile = page.locator('[data-preview="' + name + '"]');
  const poster = tile.locator("img");
  const challenge = ["drum", "guitar", "duo"].includes(name);
  const session =
    name === "session" || name === "high-session" || name === "wa-session";
  const card = page.locator(`.lcd > .challenge-preview[data-track="${name}"]`);
  await expect(poster).toHaveAttribute(
    "src",
    challenge
      ? `./assets/challenge-${name}.jpg`
      : name === "session"
        ? "./assets/cz-entry.jpg"
        : name === "high-session"
          ? "./assets/high-entry.jpg"
          : name === "wa-session"
            ? "./assets/wa-entry.jpg"
            : name === "finale"
              ? "./assets/finale.jpg"
              : `./posters/${name}.jpg`,
  );
  await expect
    .poll(() => poster.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);
  const start = (await playLog(page)).length;
  // A challenge card ends itself after challengeIntroMs (1.1s). Hold its
  // timer so a slow browser still reaches the stop button while it plays.
  // The page clock keeps running until pauseAt, which cannot go back, so
  // aim past the round trip. Nothing before the tile click waits on it.
  if (challenge)
    await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
  await tile.click();
  const panel = page.locator("#lowerPanel");
  await expect(panel).toHaveAttribute("data-action", "skip");
  if (session) {
    const result = page.locator("#awardArt:not([data-primed])");
    await expect(result).toBeVisible({ timeout: 9500 });
    await expect(result.locator("> div")).toHaveText(
      name === "wa-session"
        ? "和楽器セッション セッション成功で上位ライブRUSH！？"
        : (await tile.innerText()).replace(
            "突入",
            "チャレンジ セッション成功でボーナス！？",
          ),
    );
    await expect(result.locator(".entry-dust i")).toHaveCount(13);
    await expect(film).toBeHidden();
  } else if (challenge) {
    await expect(card.locator("b")).toHaveText(
      await tile.locator("span").innerText(),
    );
    await expect(film).toBeHidden();
  } else {
    await expect(film).toHaveAttribute("src", "./assets/" + name + ".mp4");
    await expect(film).toBeVisible();
    await page.waitForFunction(
      () =>
        document.querySelector<HTMLVideoElement>(".lcd > video")!.currentTime >
        0.04,
    );
  }
  // Check the real decoded cabinet samples, even when ordinary movies
  // are disabled. A late first decoded frame can already include the rise.
  const effects = (await playLog(page))
    .slice(start)
    .filter((t) => t.key !== "dialogue");
  const expected: string[] = [];
  if (session) expected.push("reveal", "rise");
  if (name === "live") expected.push("stEntry");
  if (name === "drum" || name === "duo") expected.push(`${name}Entry`);
  expect(
    effects.map((t) => t.key),
    name,
  ).toEqual(expected);
  const stop = page.locator("#endPreview");
  await stop.click();
  await expect(card).toHaveCount(0);
  if (session) await expect(page.locator("#awardArt")).toBeHidden();
  await expect(film).toBeHidden();
  await expect(film).toHaveJSProperty("paused", true);
  await expect(stop).toBeDisabled();
  await expect(panel).toHaveAttribute("data-action", "start");
  await expect(page.locator("main")).not.toHaveClass(/freeze|rainbow/);
  if (challenge) await page.clock.resume();
}

test("プレビューに切り替えるとオートは停止し、途中のリールと次回予約を保つ", async ({
  page,
}) => {
  // Hold the first automatic lever until this test explicitly advances time.
  const epoch = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: epoch });
  await page.clock.pauseAt(epoch + 60_000);
  await page.goto("/");
  await forceNext(page, "bell", 4);
  await page.click("#lowerPanel");
  await page.keyboard.press("2");
  await forceNext(page, "at", 2);
  const before = await saved(page);
  await openDebug(page, "films");
  await page.click('[data-preview="live"]');
  await expect(page.locator(".lcd > video")).toBeVisible();
  await page.keyboard.press("1");
  await page.locator(".reel").last().click();
  await page.click("#lowerPanel");
  await expect(page.locator(".stops button:enabled")).toHaveCount(2);
  expect(await saved(page)).toBe(before);
  for (const key of ["1", "3"]) await page.keyboard.press(key);
  await page.clock.fastForward(500);
  await expect(page.locator("#coins")).toHaveText("512");
  await expect(page.locator("#queued")).toContainText("通常ST");
  await toggleAuto(page);
  await expect(page.locator("#auto")).toHaveAttribute("aria-pressed", "true");
  await openDebug(page, "films");
  await page.click('[data-preview="stage-duo"]');
  await expect(page.locator("#auto")).toHaveAttribute("aria-pressed", "false");
  await page.click(".lcd > video");
  await page.clock.fastForward(5000);
  await expect(page.locator("#queued")).toContainText("通常ST");
  await expect(page.locator("#games")).toHaveText("1");
  await expect(page.locator(".spinning")).toHaveCount(0);

  // Conversely, when the first lever fires before preview, the reservation
  // belongs to that spin. Preview must not return it to the queue.
  await toggleAuto(page);
  await page.clock.fastForward(5000);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator("#queued")).toBeEmpty();
  const underway = await saved(page);
  expect(JSON.parse(underway ?? "").s.spin).toMatchObject({
    event: "at",
    forced: true,
    stopped: [],
  });
  await openDebug(page, "films");
  await page.click('[data-preview="stage-duo"]');
  await expect(page.locator("#auto")).toHaveAttribute("aria-pressed", "false");
  await page.click(".lcd > video");
  await page.clock.fastForward(5000);
  expect(await saved(page)).toBe(underway);
});

test("再読み込み直後の最初の入力を取りこぼさず回転を再開する", async ({
  page,
}) => {
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { code: "Space" }));
    });
  });
  await page.goto("/");
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "stop",
  );
  await expect(page.locator("#coins")).toHaveText("497");
  await page.reload();
  await expect(page.locator(".stops button:enabled")).toHaveCount(2);
  await expect(page.locator("#coins")).toHaveText("497");
});

test("役は2クリックで予約でき、直前の予約は1クリックで繰り返せる", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/");
  await page.click("#tab-role");
  await page.click('[data-draw="flag:melon"]');
  await expect(page.locator("#debugQueue")).toHaveText("スイカ");
  await expect(page.locator('[data-draw="flag:melon"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator("#recentDraws")).toBeHidden();
  await page.click("#cancelFlag");
  await expect(page.locator("#debugQueue")).toHaveText("通常抽選");
  await page.reload();
  await page.click("#recentDraws button");
  await expect(page.locator("#debugQueue")).toHaveText("スイカ");
});

for (const [width, height] of [
  [1440, 900],
  [390, 844],
] as const)
  test(`どのタブも縦スクロールなしで全項目を見渡せる ${width}x${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await openDebug(page);
    for (const tab of await page.getByRole("tab").all()) {
      await tab.click();
      const overflow = await page
        .locator(".debug-pane:not([hidden])")
        .evaluate((el) => el.scrollHeight - el.clientHeight);
      expect(overflow, await tab.innerText()).toBeLessThanOrEqual(1);
    }
  });

for (const [width, height] of [
  [1366, 768],
  [320, 568],
] as const)
  test(`条件や会話の詳細を開いても左のタブが残り、押すと一覧に切り替わる ${width}x${height}`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    const tabs = page.getByRole("tab");
    const sheet = page.locator(".debug-sheet:visible");
    const fits = async (name: string) => {
      const tab = await page.locator(".debug-tabs").boundingBox();
      const box = await sheet.boundingBox();
      if (!tab || !box) throw Error("missing sheet");
      expect(box.x, name).toBeGreaterThanOrEqual(tab.x + tab.width - 1);
      const overflow = await sheet.evaluate((el) =>
        Math.max(
          ...[el, ...el.querySelectorAll(".sheet-body, .sheet-actions")].map(
            (node) => node.scrollWidth - node.clientWidth,
          ),
        ),
      );
      expect(overflow, name).toBeLessThanOrEqual(1);
    };
    for (const id of ["place", "omen", "cz", "st", "bonus"] as const) {
      await openDebug(page, id);
      const keys = await page
        .locator(`#debug-${id} [data-edit]`)
        .evaluateAll((els) => els.map((el) => el.getAttribute("data-edit")!));
      for (const key of keys) {
        await page.click(`#debug-${id} [data-edit="${key}"]`);
        await fits(key);
        await expect(page.locator("#tab-" + id)).toHaveAttribute(
          "aria-selected",
          "true",
        );
        // The pressed tab closes the sheet, even when it is the current one.
        await page.click("#tab-" + id);
        await expect(sheet).toHaveCount(0);
      }
    }
    await openDebug(page, "st");
    await page.click('[data-edit="flag:at"]');
    await page.screenshot({ path: info.outputPath("conditions.png") });
    await expect(tabs).toHaveCount(9);
    await page.click("#tab-talk");
    await expect(sheet).toHaveCount(0);
    await page.locator("#talkList .talk-key").nth(1).click();
    await fits("talk");
    await page.screenshot({ path: info.outputPath("talk.png") });
    await page.locator("#tab-talk").press("ArrowUp");
    await expect(sheet).toHaveCount(0);
    await expect(page.locator("#debug-place")).toBeVisible();
    await expect(page.locator("#tab-place")).toBeFocused();
    await openDebug(page, "st");
    await page.click('[data-edit="flag:at"]');
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    await expect(page.locator('[data-edit="flag:at"]')).toBeFocused();
  });

for (const [width, height] of [
  [1366, 768],
  [320, 568],
] as const)
  test(`移動や予約をしても条件・会話の詳細・分類を保ち、続けて使える ${width}x${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await openDebug(page, "st");
    await page.click('[data-edit="flag:at"]');
    const group = page.locator("#drawGroups button").last();
    await group.click();
    for (let i = 0; i < 2; i++) {
      await page.click("#queueFlag");
      await expect(page.locator("#lowerPanel")).toBeFocused();
      await openDebug(page);
      await expect(page.locator("#drawSheet")).toBeVisible();
      await expect(group).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator("#undoText")).toHaveText(
        "「通常ST」へ移動しました",
      );
      await expect(page.locator("#debugQueue")).toHaveText("通常抽選");
    }
    await openDebug(page, "talk");
    // A conversation of another place moves the cabinet there.
    await page.selectOption("#talkGroup", "daily.river");
    await page.locator("#talkList .talk-key").nth(1).click();
    const words = await page.locator("#talkSheetTitle").innerText();
    for (let i = 0; i < 2; i++) {
      await page.click("#reserveTalk");
      await openDebug(page);
      await expect(page.locator("#talkSheet")).toBeVisible();
      await expect(page.locator("#talkSheetTitle")).toHaveText(words);
    }
    await openDebug(page, "st");
    await openDebug(page, "talk");
    await expect(page.locator("#talkGroup")).toHaveValue("daily.river");
  });

for (const [width, height] of [
  [1366, 768],
  [390, 844],
] as const)
  test(`再読み込みしてもタブ・条件・会話・背景の選択を保つ ${width}x${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await openDebug(page, "place");
    await choose(page, "outingArt", 1);
    await choose(page, "scenery", "alt");
    await openDebug(page, "st");
    await page.click('[data-edit="flag:at"]');
    const left = page.locator("#draw-left");
    await left.fill("30");
    const group = page.locator("#drawGroups button").last();
    await group.click();
    await page.reload();
    // The keys still belong to the cabinet.
    await expect(page.locator("body")).toBeFocused();
    await openDebug(page);
    await expect(page.locator("#tab-st")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(page.locator("#drawSheet")).toBeVisible();
    await expect(group).toHaveAttribute("aria-pressed", "true");
    await expect(left).toHaveValue("30");
    await page.click("#drawSheet .sheet-back");
    await expect(page.locator('[data-edit="flag:at"]')).toBeFocused();
    await openDebug(page, "place");
    await expect(chosen(page, "outingArt")).toHaveValue("1");
    await expect(chosen(page, "scenery")).toHaveValue("alt");

    await openDebug(page, "talk");
    await page.selectOption("#talkGroup", "daily.river");
    await page.locator("#talkList .talk-key").nth(1).click();
    const words = await page.locator("#talkSheetTitle").innerText();
    await page.locator("#talkEndings input").last().check();
    const ending = await chosen(page, "talkEnding").inputValue();
    await page.reload();
    await openDebug(page);
    await expect(page.locator("#talkSheetTitle")).toHaveText(words);
    await expect(chosen(page, "talkEnding")).toHaveValue(ending);
    await openDebug(page, "talk");
    await expect(page.locator("#talkSheet")).toBeHidden();
    await expect(page.locator("#talkGroup")).toHaveValue("daily.river");
    await page.fill("#talkSearch", "ポテト");
    const count = await page.locator("#talkList [data-talk]").count();
    await page.reload();
    await openDebug(page);
    await expect(page.locator("#talkSearch")).toHaveValue("ポテト");
    await expect(page.locator("#talkList [data-talk]")).toHaveCount(count);
  });
