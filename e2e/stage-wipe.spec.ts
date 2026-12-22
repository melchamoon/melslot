import { dailyLocations } from "../src/daily-stage.ts";
import type { Page, Request, TestInfo } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import { forceNext, openDebug } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { diagnose } from "./diagnostics.ts";
import { fixTalks } from "./talks.ts";

const cut = ".lcd > .scene-cut";
const layer = cut + " > .stage-wipe";
const lever = (page: Page) => page.keyboard.press("Space");
async function stop(page: Page, keys = "231") {
  for (const key of keys) await page.keyboard.press(key);
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0.99;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  const now = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  await page.goto("/");
});

async function load(page: Page, values: Partial<GameState>) {
  await page.evaluate(
    (s) => {
      window.testSave.setItem(
        "melslot.v3",
        JSON.stringify({ s, levels: {}, sound: false }),
      );
    },
    { ...initial(), ...values },
  );
  await page.reload();
}

async function enter(page: Page, name: string) {
  await expect(page.locator(cut)).toHaveCount(0);
  await lever(page);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator(cut)).toHaveAttribute("data-wipe", name);
  await expect(page.locator(cut)).not.toHaveAttribute("data-waiting", "");
  await expect(page.locator(cut)).toHaveAttribute("aria-hidden", "true");
  await expect(page.locator(layer)).toHaveCSS("pointer-events", "none");
  await expect(page.locator(layer)).toHaveText("");
  const order = await page.locator(layer).evaluate((surface) => {
    const depth = (el: Element) => Number(getComputedStyle(el).zIndex);
    const hud = document.querySelectorAll(
      ".lcd > :is(#stage,#count,.lyric,#practiceResult,#practiceBoard)",
    );
    const frame = surface.parentElement!.querySelector(".scene-frame")!;
    if (surface.parentElement!.dataset.wipe === "page")
      return (
        depth(surface) > depth(frame) &&
        Array.from(hud).every((label) =>
          label.matches("#stage,.lyric")
            ? depth(label) > depth(surface)
            : depth(label) < depth(frame),
        )
      );
    return Array.from(hud).every(
      (label) => depth(surface) < depth(label) && depth(label) < depth(frame),
    );
  });
  expect(order).toBe(true);
}

// Pin CSS time independently from the paused game clock. This also samples
// the moving camera and the extra mirror lights at exactly the same instant.
async function still(page: Page, info: TestInfo, ms: number) {
  const lcd = page.locator(".lcd");
  const frame = await lcd.evaluate((box, t) => {
    for (const fx of box.getAnimations({ subtree: true })) {
      fx.pause();
      fx.currentTime = t;
    }
    const old = getComputedStyle(box.querySelector(".scene-frame")!);
    return { aperture: old.maskSize + old.clipPath, opacity: old.opacity };
  }, ms);
  expect(Number(frame.opacity)).toBeGreaterThanOrEqual(0);
  const name = await page.locator(cut).getAttribute("data-wipe");
  await lcd.screenshot({
    path: info.outputPath(
      name +
        "-" +
        (await page.locator("main").getAttribute("data-location")) +
        "-" +
        ms +
        ".png",
    ),
  });
  return frame.aperture + "/" + frame.opacity;
}

test("日常10地点のページめくり。小画面でも第1停止から150ms以内に片付き、次の数字を妨げない", async ({
  page,
}, info) => {
  // Stay silent before the change, then talk in the new place.
  await fixTalks(page, [0.99, 0, 0.4]);
  await page.setViewportSize({ width: 320, height: 568 });
  for (const target of Object.keys(dailyLocations)) {
    const previous = target === "night" ? "arcade" : "night";
    const choices = Object.keys(dailyLocations).filter(
      (place) => place !== previous,
    );
    await load(page, {
      since: 3,
      games: 3,
      daily: { place: previous, remaining: 1, pending: false },
    });
    await page.evaluate(
      (roll) => {
        const random = crypto.getRandomValues.bind(crypto);
        crypto.getRandomValues = (values) => {
          if (values instanceof Uint32Array && values.length === 2) {
            values[0] = Math.floor(roll * 2 ** 32);
            values[1] = 2 ** 31;
            return values;
          }
          return random(values);
        };
      },
      (choices.indexOf(target) + 0.5) / choices.length,
    );
    await lever(page);
    await stop(page);
    await enter(page, "page");
    await expect(page.locator("main")).toHaveAttribute("data-location", target);
    await expect(page.locator(".lyric [data-speaker] span")).toBeVisible();
    await expect(page.locator(cut + " > .scene-frame")).toHaveCSS(
      "animation-name",
      "turn-page",
    );
    const halfway = await still(page, info, 205);
    expect(await still(page, info, 520)).not.toBe(halfway);
    await stop(page, "2");
    await expect(page.locator(cut)).toHaveAttribute("data-finishing", "");
    await page.clock.fastForward(150);
    await expect(page.locator(cut)).toHaveCount(0);
    await expect(page.locator(".spinning")).toHaveCount(2);
  }
});

test("デバッグで別の場所の差分絵へ移動するときだけページをめくる", async ({
  page,
}) => {
  await load(page, {
    since: 3,
    games: 3,
    daily: { place: "night", remaining: 40, pending: false },
  });
  for (const variant of ["alt", "normal"]) {
    await openDebug(page, "draw");
    await page.selectOption("#dailyPlace", "river");
    await page.selectOption("#scenery", variant);
    await page.click("#moveDaily");
    await expect(page.locator(cut)).toHaveAttribute(
      "data-cut",
      variant === "alt" ? "place" : "return",
    );
    await expect(page.locator(cut + '[data-wipe="page"]')).toHaveCount(
      variant === "alt" ? 1 : 0,
    );
    await page.reload();
    await expect(page.locator(cut)).toHaveCount(0);
  }
});

test("夜の公園は街灯から開き、人物を二重に写さない。途中の復元で再演しない", async ({
  page,
}, info) => {
  await enter(page, "lantern");
  await expect(page.locator("#stage")).toHaveText("夜の公園");
  const frames = new Set<string>();
  for (const ms of [145, 285, 720]) frames.add(await still(page, info, ms));
  expect(frames.size).toBe(3);
  await page.reload();
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator(cut)).toHaveCount(0);
  await expect(page.locator("#stage")).toHaveText("夜の公園");
  await stop(page);
  await lever(page);
  await expect(page.locator(layer)).toHaveCount(0);
});

test("特訓場は会話の次のレバーから、窓の光でつなぐ。暗くせず、途中で止めても残さない", async ({
  page,
}, info) => {
  await load(page, { since: 300, games: 1300 });
  for (let i = 0; i < 2; i++) {
    await lever(page);
    await expect(page.locator(layer)).toHaveCount(0);
    await stop(page);
  }
  await enter(page, "window");
  await expect(page.locator("#stage")).toHaveText("秘密の特訓場");
  const frames = new Set<string>();
  for (const ms of [160, 360, 620]) frames.add(await still(page, info, ms));
  expect(frames.size).toBe(3);
  await stop(page, "1");
  await expect(page.locator("#stage")).toHaveText("秘密の特訓場");
  await expect(page.locator(cut)).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(2);
});

test("練習開始でスティックを交差。次のギターで二段の目盛りを保つ", async ({
  page,
}, info) => {
  await load(page, { since: 9, games: 9 });
  await forceNext(page, "practice16");
  await lever(page);
  await stop(page);
  await enter(page, "sticks");
  await expect(page.locator("#practiceBoard")).toBeVisible();
  await expect(page.locator(layer + " i")).toHaveCount(2);
  await still(page, info, 300);
  const crossed = await page.locator(layer).evaluate((box) => {
    const [left, right] = Array.from(box.children, (e) =>
      e.getBoundingClientRect(),
    );
    return (
      left.left < right.left &&
      left.right > right.left &&
      right.right < box.getBoundingClientRect().right
    );
  });
  expect(crossed).toBe(true);
  for (const ms of [470, 800, 1490]) await still(page, info, ms);
  await stop(page, "1");
  await expect(page.locator(".spinning")).toHaveCount(2);
  await expect(page.locator(cut)).toHaveCount(0);
  await stop(page, "23");
  for (let i = 1; i < 7; i++) {
    await lever(page);
    await expect(page.locator(layer)).toHaveCount(0);
    await stop(page);
  }
  await enter(page, "strings");
  await expect(page.locator("#practiceBoard.double")).toBeVisible();
  await expect(page.locator("#practiceResult")).toHaveText("練習続行！");
  await expect(page.locator("#practiceResult span")).toBeHidden();
  await still(page, info, 300);
  await stop(page);
  await expect(page.locator(cut)).toHaveCount(0);
});

test("練習の画像待ちで二本の軌跡を止める。先に押すと読み込み後にも戻らない", async ({
  page,
}) => {
  await load(page, { since: 2, games: 2 });
  await forceNext(page, "practice8");
  const imagePath = "/assets/practice.jpg";
  const requests: { event: string; at: number }[] = [];
  const record = (event: string) => requests.push({ event, at: Date.now() });
  const recordImage = (event: string, request: Request) => {
    if (new URL(request.url()).pathname.endsWith(imagePath)) record(event);
  };
  page.on("request", (request) => recordImage("request", request));
  page.on("requestfinished", (request) =>
    recordImage("requestfinished", request),
  );
  page.on("requestfailed", (request) => recordImage("requestfailed", request));
  let beforeRelease: unknown;
  diagnose("practiceImageWait", async () => ({ requests, beforeRelease }));
  let deliver!: () => void;
  const pending = new Promise<void>((resolve) => {
    deliver = resolve;
  });
  await page.route("**/assets/practice.jpg", async (route) => {
    record("route held");
    await pending;
    record("route released");
    await route.continue();
  });
  try {
    await lever(page);
    await stop(page);
    await lever(page);
    await expect(page.locator(cut)).toHaveAttribute("data-waiting", "");
    const sticks = page.locator(layer + " > i");
    await expect(sticks).toHaveCount(2);
    await expect(sticks.first()).toHaveCSS("animation-play-state", "paused");
    await page.clock.fastForward(580);
    await expect(sticks.last()).toHaveCSS("opacity", "0");
    await stop(page, "1");
    await expect(page.locator(".spinning")).toHaveCount(2);
    await expect(page.locator(cut)).toHaveCount(0);
  } catch (error) {
    // Teardown releases the image. Capture the cut while the route is still
    // held to distinguish an early load from a CSS animation that ignored it.
    beforeRelease = await page.evaluate(
      ({ cutSelector, layerSelector }) => ({
        waiting: document
          .querySelector(cutSelector)
          ?.hasAttribute("data-waiting"),
        clock: performance.now(),
        background: getComputedStyle(document.querySelector(".lcd")!)
          .backgroundImage,
        sticks: [...document.querySelectorAll(layerSelector + " > i")].map(
          (el) => ({
            css: getComputedStyle(el).animationPlayState,
            animations: el.getAnimations().map((animation) => ({
              state: animation.playState,
              time: animation.currentTime,
            })),
          }),
        ),
      }),
      { cutSelector: cut, layerSelector: layer },
    );
    throw error;
  } finally {
    record("deliver");
    deliver();
  }
  await page.evaluate(async () => {
    const old = new Image();
    old.src = new URL("assets/practice.jpg", document.baseURI).href;
    await old.decode();
  });
  await page.clock.fastForward(1600);
  await expect(page.locator(cut)).toHaveCount(0);
  await expect(page.locator("#practiceBoard")).toBeVisible();
});
