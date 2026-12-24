import { finishReveal } from "./award-controls.ts";
import type { Locator, Page } from "@playwright/test";
import type { HoldStory } from "../src/engine/types.ts";
import { forceDetails, forceNext } from "./debug.ts";
import { heldScreenshot } from "./held-screenshot.ts";
import { expect, test } from "./fixtures.ts";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.goto("/");
});

async function turn(page: Page) {
  await page.click("#lowerPanel");
  for (const i of "123") await page.keyboard.press(i);
}

async function song(page: Page, game: "8" | "16", route: string, prize = "") {
  await forceDetails(page, game === "8" ? "fail8" : "fail16", {
    songGame: "3",
    game,
    route,
    prize,
  });
  await turn(page);
  await turn(page);
  await expect(page.locator("#suspense")).toBeVisible();
  await expect(page.locator(".lcd")).toHaveCSS(
    "background-image",
    /backstage[.]jpg/,
  );
}

// Pin entry animations before the lever. A delayed screenshot after a normal
// expect would miss the first frame entirely, including a transparent root.
async function pin(page: Page) {
  await page.addStyleTag({
    content: `#failure, #failure::before, #failure > *, #awardArt, #awardArt > *, #awardArt::before {
      animation-play-state: paused !important;
    }`,
  });
}
async function covered(page: Page, selector: string, art: RegExp) {
  const root = page.locator(selector);
  await expect(root).toHaveCSS("background-image", art);
  const states = await root.evaluate((card) => {
    const lcd = card.closest(".lcd")!.getBoundingClientRect();
    const actors = card.getAnimations({ subtree: true });
    return [0, 48, 140, 215].map((ms) => {
      for (const animation of actors) animation.currentTime = ms;
      const box = card.getBoundingClientRect();
      const style = getComputedStyle(card);
      return [
        style.opacity,
        style.transform,
        box.top <= lcd.top + 0.5 &&
          box.bottom >= lcd.bottom - 0.5 &&
          box.left <= lcd.left + 0.5 &&
          box.right >= lcd.right - 0.5,
        style.backgroundColor !== "rgba(0, 0, 0, 0)",
      ];
    });
  });
  for (const state of states) expect(state).toEqual(["1", "none", true, true]);
}

// The picture's own crop: the camera's pan and the question's zoom together.
async function crop(picture: Locator) {
  return picture.evaluate((el) => {
    const lcd = el.closest(".lcd")!.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    return [box.x - lcd.x, box.y - lcd.y, box.width];
  });
}
// The pan stops anywhere, and the copied transform has six digits. Rounding
// both crops would split equal ones whenever they straddle a rounding step.
function expectSameCrop(actual: number[], framed: number[]) {
  for (const [i, px] of framed.entries())
    expect(
      Math.abs(actual[i] - px),
      JSON.stringify({ actual, framed }),
    ).toBeLessThan(0.05);
}

async function postpone(page: Page, name: string) {
  let release!: () => void;
  const loaded = new Promise<void>((done) => {
    release = done;
  });
  await page.route("**/assets/" + name + ".jpg", async (route) => {
    await loaded;
    await route.continue();
  });
  return release;
}

async function freezeExit(page: Page) {
  const now = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  await page.addStyleTag({
    content: ".scene-cut,.scene-cut * {animation-play-state:paused!important}",
  });
}

test("和楽器の失敗画は専用画像で表示し、MAX BET後はリザルトから復帰する", async ({
  page,
}, info) => {
  await forceDetails(page, "extra", { result: "fail" });
  await turn(page);
  await turn(page);
  const card = page.locator("#failure");
  await expect(card).toContainText("和楽器セッション失敗", { timeout: 7500 });
  await expect(page.locator(".spinning")).toHaveCount(0);
  const image = await card.evaluate(
    (layer) => getComputedStyle(layer, "::before").backgroundImage,
  );
  expect(image).toContain("wa-miss.jpg");
  const stage = page.locator("main");
  await expect(stage).toHaveAttribute("data-location", "night-park");
  await page.keyboard.press("b");
  await expect(page.locator("#recap")).toBeVisible();
  await freezeExit(page);
  await page.keyboard.press("Space");
  await expect(stage).toHaveAttribute("data-location", "night-park");
  const frame = page.locator('.scene-cut[data-cut="return"] > .scene-frame');
  await expect(frame).toContainText("TOTAL");
  await expect(frame.locator("[id]")).toHaveCount(0);
  await page
    .locator(".lcd")
    .screenshot({ path: info.outputPath("wagakki-return.png") });
  await page.keyboard.press("1");
  await expect(frame).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(2);
  await page.keyboard.press("2");
  await page.keyboard.press("3");
  await page.keyboard.press("Space");
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator(".scene-cut")).toHaveCount(0);
});

for (const game of ["8", "16"] as const) {
  test(
    game + "Gの楽曲は煽りの背景から失敗に直接移り、放課後や次のG数を見せない",
    async ({ page }, info) => {
      await song(page, game, game === "8" ? "short" : "retry");
      if (game === "16") await page.reload();
      await pin(page);
      const backdrop = page.locator("#backdrop");
      await expect(backdrop).toHaveCSS("scale", "1.08");
      const framed = await crop(backdrop);
      await page.click("#lowerPanel");
      const failure = page.locator("#failure");
      await expect(failure).toContainText("もう一歩…");
      const outgoing = failure.locator(".failure-outgoing");
      expectSameCrop(await crop(outgoing), framed);
      await expect(outgoing).toHaveCSS("background-image", /backstage[.]jpg/);
      await expect(outgoing).toHaveCSS("opacity", "1");
      await page
        .locator(".lcd")
        .screenshot({ path: info.outputPath("first.png") });
      await covered(page, "#failure", /backstage[.]jpg/);
      await expect(outgoing).toHaveCSS("opacity", "0");
      await expect(page.locator(".scene-cut")).toHaveCount(0);
      await page
        .locator(".lcd")
        .screenshot({ path: info.outputPath("readable.png") });
      await page.reload();
      await expect(failure).toHaveCSS("background-image", /session-miss[.]jpg/);
      await expect(failure).toHaveCSS("opacity", "1");
      for (const key of "132") await page.keyboard.press(key);
      await expect(failure).toContainText("もう一歩…");
      await page.click("#lowerPanel");
      await expect(page.locator(".failure-card")).toHaveCount(0);
      await expect(page.locator("#stage")).toHaveText("ゲームセンター");
    },
  );
}

test("8G失敗から後半に続くときも共通の失敗画面。次のレバーで目元のカットインから練習継続", async ({
  page,
}, info) => {
  const release = await postpone(page, "frets");
  try {
    await song(page, "8", "retry");
    await page.click("#lowerPanel");
    const still = page.locator("#failure");
    await expect(still).toHaveCSS("background-image", /session-miss[.]jpg/);
    await expect(still).toHaveCSS("opacity", "1");
    await expect(still).toHaveText("もう一歩…あのフレーズ、もう一度やろう。");
    await expect(still).not.toHaveAttribute("data-continued");
    await expect(page.locator(".scene-cut, .title-card")).toHaveCount(0);
    await expect(page.locator("#practiceResult")).toBeHidden();
    for (const key of "132") await page.keyboard.press(key);
    await page.keyboard.press("b");
    await expect(still).toBeVisible();
    await expect(page.locator(".title-card")).toHaveCount(0);
    await expect(page.locator("#practiceResult")).toBeHidden();
    await page.locator(".lcd").screenshot({
      path: info.outputPath("retry.png"),
      animations: "disabled",
    });
  } finally {
    release();
  }
  await page.reload();
  await expect(page.locator("#failure")).toHaveText(
    "もう一歩…あのフレーズ、もう一度やろう。",
  );
  await expect(page.locator(".title-card")).toHaveCount(0);
  await freezeExit(page);
  await page.click("#lowerPanel");
  // The old picture waits under the title until its words have changed.
  const cut = page.locator(".scene-cut[data-cut=retry]");
  await expect(cut).toHaveCount(1);
  await expect(cut.locator("[data-caption]")).toHaveCount(2);
  for (const words of ["b", "small"])
    await expect(cut.locator(`[data-caption="${words}"]`)).toHaveCSS(
      "animation-name",
      "retry-fade",
    );
  await expect(cut.locator(".scene-frame")).toHaveCSS(
    "animation-delay",
    "0.75s",
  );
  const title = page.locator('.title-card[data-title="retry"]');
  await expect(title).toHaveText("ギター練習もう一回！");
  await expect(title).toHaveCSS("pointer-events", "none");
  const face = title.locator(".st-last-cut");
  await expect(face).toHaveCount(1);
  await expect(face).toHaveAttribute("data-cut", "normal");
  await expect(face).toHaveAttribute("data-face", "string");
  await expect(page.locator("#failure")).toHaveCount(0);
  await expect(page.locator("#practiceResult")).toBeHidden();
  await expect(page.locator("#stage")).toHaveText("ギター練習");
  await expect(page.locator(".lcd")).toHaveCSS(
    "background-image",
    /frets[.]jpg/,
  );
  // An early stop shows the second half at once and never replays the cut.
  await page.keyboard.press("1");
  await expect(page.locator(".spinning")).toHaveCount(2);
  await expect(
    page.locator(".scene-cut,.failure-card,.title-card"),
  ).toHaveCount(0);
  await expect(page.locator("#practiceResult")).toBeHidden();
  await page.reload();
  await expect(page.locator(".title-card")).toHaveCount(0);
  await expect(page.locator("#stage")).toHaveText("ギター練習");
});

test("成功絵の読み込みは3停止を妨げず次のレバー後に届いても再表示しない", async ({
  page,
}, info) => {
  const release = await postpone(page, "cz-entry");
  // Firefox and WebKit reuse the copy loaded at startup without a request.
  // Reload so that copy waits too and the card really misses its picture.
  await page.reload({ waitUntil: "domcontentloaded" });
  try {
    await song(page, "8", "short", "cz");
    await pin(page);
    await page.click("#lowerPanel");
    await expect(page.locator("#reels")).toHaveAttribute("aria-busy", "true");
    await finishReveal(page);
    await covered(page, "#awardArt", /backstage[.]jpg/);
    await expect(page.locator("#awardArt > img")).toHaveCount(0);
    await heldScreenshot(page.locator(".lcd"), info.outputPath("waiting.png"));
    for (const key of "132") await page.keyboard.press(key);
    await expect(page.locator("#awardArt")).toBeVisible();
    await page.click("#lowerPanel");
    await expect(page.locator("#awardArt")).toBeHidden();
  } finally {
    release();
  }
  await page.waitForLoadState("networkidle");
  await expect(page.locator("#awardArt > img, #awardArt:visible")).toHaveCount(
    0,
  );
});

// A matching filename can hide a doubled assets/assets directory: the SPA
// fallback even answers with HTTP 200. The ST card paints the photo;
// ::before only shades the caption, unlike the other failure scenes.
const tech = { count: 1, answer: 2, unison: 3 };
async function checkStoryPicture(card: Locator, story: HoldStory) {
  await expect(card).toBeVisible();
  const { paint, expected, shade, fallback } = await card.evaluate(
    (node, file) => {
      const style = getComputedStyle(node);
      const failure = node.id === "failure";
      return {
        paint: style.backgroundImage,
        expected: new URL(file, document.baseURI).href,
        shade: failure
          ? getComputedStyle(node, "::before").backgroundImage
          : null,
        fallback: style.getPropertyValue("--still"),
      };
    },
    "assets/st-" +
      ((await card.getAttribute("id")) === "failure" ? "fail-" : "move-") +
      tech[story] +
      ".jpg",
  );
  const url = 'url("' + expected + '")';
  expect(paint).toContain(url);
  if (shade !== null) {
    expect(shade).toContain("linear-gradient(");
    expect(shade).not.toContain("url(");
    expect(fallback).toContain(url);
  }
  const size = await card.evaluate(async (_, src) => {
    const image = new Image();
    image.src = src;
    await image.decode();
    return image.naturalWidth * image.naturalHeight;
  }, expected);
  expect(size).toBeGreaterThan(0);
}

async function checkStoryFailure(card: Locator, story: HoldStory) {
  await expect(card).toHaveCSS(
    "background-image",
    new RegExp("st-fail-" + tech[story] + "[.]jpg"),
  );
  await checkStoryPicture(card, story);
  await expect(card).toHaveAttribute("data-kind", "hold");
  await expect(card).toHaveAttribute("data-story", story);
  await expect(card).toHaveText("チャレンジ失敗");
  await expect(card.locator("b")).toHaveText("チャレンジ失敗");
  await expect(card.locator("b em")).toHaveText("失敗");
  await expect(card.locator("strong")).toHaveCount(0);
  await expect(card.locator("span, small, .last-echo")).toHaveCount(0);
  await expect(card).toHaveCSS("background-size", "cover");
}

async function finalStop(page: Page, story: HoldStory, win: boolean) {
  await forceDetails(page, "hold", {
    phase: "st",
    hold: win ? "judge" : "",
    move: String(tech[story]),
    holdTotal: story === "unison" ? "3" : "2",
    holdLeft: "1",
  });
  await turn(page);
  await turn(page);
  await expect(page.locator("#stStory")).toHaveAttribute(
    "data-step",
    "suspense",
  );
}

for (const story of ["count", "answer", "unison"] as const) {
  test(
    "STの最終停止の顔アップから専用の失敗絵に切り替えて復元・" + story,
    async ({ page }, info) => {
      await page.setViewportSize({ width: 320, height: 568 });
      await finalStop(page, story, false);
      await pin(page);
      await page.click("#lowerPanel");
      const card = page.locator("#failure");
      await covered(
        page,
        "#failure",
        new RegExp("st-close-" + tech[story] + "[.]jpg"),
      );
      await checkStoryFailure(card, story);
      await page.reload();
      await checkStoryFailure(card, story);
      await expect(card).toHaveAttribute("data-restored", "");
      await expect(card.locator("b")).toHaveCSS("animation-name", "none");
      await page.keyboard.press("3");
      await expect(page.locator(".spinning")).toHaveCount(2);
      await checkStoryFailure(card, story);
      for (const key of "12") {
        await page.keyboard.press(key);
        await checkStoryFailure(card, story);
      }
      await page.reload();
      await checkStoryFailure(card, story);
      await page.locator(".lcd").screenshot({
        path: info.outputPath(story + ".png"),
      });
      await expect(page.locator("#stStory")).toHaveAttribute(
        "data-step",
        "miss",
      );
      await page.click("#lowerPanel");
      await expect(card).toHaveCount(0);
      await expect(page.locator("#stStory")).toBeHidden();
    },
  );
}

test("ST成功の確定絵を待つ間と復元後も演目の背景を読める", async ({ page }) => {
  const release = await postpone(page, "bonus-celebrate");
  const card = page.locator("#awardArt[data-confirmed]");
  try {
    await finalStop(page, "unison", true);
    await page.click("#lowerPanel");
    await finishReveal(page);
    await checkStoryPicture(card, "unison");
    await expect(card.locator(":scope > img")).toHaveCount(0);
  } finally {
    release();
  }
  await expect(card.locator(":scope > img")).toHaveCount(1);
  await page.reload();
  await checkStoryPicture(card, "unison");
});

for (const flag of ["strong", "replay"] as const) {
  test(
    "ST初回失敗予定" +
      "のレバーで" +
      flag +
      "が成立したとき、当選時は即成功を表示する",
    async ({ page }, info) => {
      await page.setViewportSize({ width: 320, height: 568 });
      await forceDetails(page, "hold", {
        phase: "st",
        hold: "",
        move: "1",
        holdTotal: "2",
        holdLeft: "1",
      });
      await turn(page);
      await turn(page);
      await forceNext(page, flag);
      // A replay at 0.5 misses the 25% rewrite at Lv.1. A strong always wins.
      if (flag === "replay")
        await page.evaluate(() => {
          Math.random = () => 0.5;
        });
      await page.click("#lowerPanel");
      const card = page.locator("#failure[data-story=count]");
      if (flag === "strong") {
        const frame = page.locator(".frame[data-jackpot]");
        await expect(frame).toHaveAttribute("data-reveal", "align");
        await expect(frame).toHaveAttribute("data-glow", "rainbow");
        await expect(page.locator("#failure")).toHaveCount(0);
        await finishReveal(page);
        const award = page.locator('#awardArt[data-kind="judge"]');
        await expect(award).toBeVisible();
        await expect(page.locator("#stStory[data-step=win]")).toBeVisible();
        await page.keyboard.press("1");
        await page.reload();
        await expect(award).toBeVisible();
        for (const k of "23") await page.keyboard.press(k);
        await expect(award).toBeVisible();
        await page.click("#lowerPanel");
        await expect(page.locator("#judgeView")).toHaveAttribute(
          "data-step",
          "ready",
        );
        return;
      }
      await expect(card).toContainText("チャレンジ失敗");
      for (const k of "13") await page.keyboard.press(k);
      await expect(card.locator("b")).toHaveText("チャレンジ失敗");
      await page.keyboard.press("2");
      const read = () =>
        page.evaluate(
          () => JSON.parse(window.testSave.getItem("melslot.v3")!).s,
        );
      const check = async () => {
        const s = await read();
        expect(s.hold).toBeNull();
        expect(s.rematch).toBeNull();
        expect(s.judge).toBeNull();
        await checkStoryFailure(card, "count");
        await expect(page.locator("#suspense")).toBeHidden();
        await expect(
          page.locator("#judgeView,#awardArt").filter({ visible: true }),
        ).toHaveCount(0);
        // Measure the resting frame after any entrance animation.
        expect(
          await card.evaluate(async (layer) => {
            await Promise.all(
              layer
                .getAnimations({ subtree: true })
                .filter((a) => a.effect?.getTiming().iterations !== Infinity)
                .map((a) => a.finished),
            );
            const lcd = layer.getBoundingClientRect();
            return [...layer.querySelectorAll("span,b,strong,small")]
              .filter((el) => {
                const range = document.createRange();
                range.selectNodeContents(el);
                const words = range.getBoundingClientRect();
                // The height of the words is that of the font, which reaches
                // past the ink and differs between browsers.
                const line = el.getBoundingClientRect();
                return (
                  words.left < lcd.left ||
                  words.right > lcd.right ||
                  line.top < lcd.top ||
                  line.bottom > lcd.bottom
                );
              })
              .map((el) => el.textContent);
          }),
        ).toEqual([]);
      };
      await check();
      await page.locator(".lcd").screenshot({
        path: info.outputPath("rematch-" + flag + ".png"),
        animations: "disabled",
      });
      await page.reload();
      await check();
      await page.click("#lowerPanel");
      await expect(card).toHaveCount(0);
      await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
      await expect(page.locator("#stStory")).toBeHidden();
    },
  );
}

test("STの最後の失敗表示は第3停止で変わらず、MAX BETで終演画面になる", async ({
  page,
}) => {
  await forceDetails(page, "hold", {
    phase: "st",
    left: "1",
    hold: "",
    move: "2",
    holdTotal: "2",
    holdLeft: "1",
  });
  await turn(page);
  await turn(page);
  await expect(page.locator("#suspense")).toBeVisible();
  await expect(page.locator("#failure")).toHaveCount(0);
  await forceNext(page, "miss");
  await page.click("#lowerPanel");
  const card = page.locator("#failure");
  await checkStoryFailure(card, "answer");
  await card.evaluate((el) => el.setAttribute("data-test-original", ""));
  for (const key of "123") {
    await page.keyboard.press(key);
    await checkStoryFailure(card, "answer");
    await expect(card).toHaveAttribute("data-test-original", "");
    await expect(page.locator("#recap")).toBeHidden();
  }
  await page.reload();
  await checkStoryFailure(card, "answer");
  await expect(page.locator("#recap")).toBeHidden();
  await page.keyboard.press("b");
  await expect(card).toHaveCount(0);
  await expect(page.locator("#recap")).toBeVisible();
  await expect(page.locator("#tourTotal")).toHaveText("TOTAL");
  await expect(page.locator("#tourValue")).toHaveText(/枚$/);
});
