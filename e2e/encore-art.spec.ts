import type { Page } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import { expect, test } from "./fixtures.ts";

const deck = "#backdrop > .st-scenes";

async function load(
  page: Page,
  phase: "st" | "main" = "st",
  left = 8,
  upper = false,
) {
  const s = initial();
  s.mode = "rush";
  s.games = 80;
  s.at = 1;
  s.upper = upper;
  s.track = upper ? "guitar" : "drum";
  s.phase = phase;
  s.left = left;
  await page.addInitScript((state) => {
    Math.random = () => 0.98;
    localStorage.setItem(
      "melslot.v1",
      JSON.stringify({ s: state, levels: {}, sound: false }),
    );
  }, s);
  const now = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.locator("#count")).toHaveText("残り " + left + " G");
}

async function finish(page: Page) {
  for (const key of "123") await page.keyboard.press(key);
}
async function shot(page: Page, name: string) {
  const stage = page.locator(deck);
  await expect(stage).toHaveAttribute("data-shot", name);
  const image = stage.locator('img[data-shot="' + name + '"]');
  await expect(image).toBeVisible();
  await expect(image).toHaveAttribute(
    "src",
    new RegExp("st-" + name + "[.]jpg"),
  );
  expect(
    await image.evaluate(
      (el) =>
        el instanceof HTMLImageElement && el.complete && el.naturalWidth > 0,
    ),
  ).toBe(true);
  return image;
}

for (const upper of [false, true]) {
  test(
    (upper ? "上位" : "通常") +
      "ATのアンコールは担当・相方・合奏の順。各停止でカメラや切替時刻を戻さない",
    async ({ page }) => {
      if (!upper) await page.setViewportSize({ width: 320, height: 568 });
      await load(page, "main", 1, upper);
      const stage = page.locator(deck);
      const main = page.locator("#backdrop > .rush-scenes");
      await expect(stage).toHaveCount(0);
      await expect(main).toHaveAttribute(
        "data-shot",
        upper ? "stage-blue" : "stage-red",
      );
      await page.keyboard.press("Space");
      await finish(page);
      await expect(stage).toHaveCount(0);
      await expect(main).toHaveCount(1);
      await page.keyboard.press("Space");
      await expect(main).toHaveCount(0);
      await expect(page.locator("#stage")).toHaveText(
        (upper ? "上位" : "") + "アンコール",
      );
      await expect(stage).toHaveAttribute("data-state", "running");
      const first = upper ? "guitar" : "drum";
      const other = upper ? "drum" : "guitar";
      const image = await shot(page, first);
      const camera = await image.evaluateHandle((el) =>
        el
          .getAnimations()
          .find(
            (a) =>
              a.effect instanceof KeyframeEffect &&
              a.effect.getKeyframes().some((frame) => "transform" in frame),
          ),
      );
      expect(
        await camera.evaluate((a) => {
          if (!a || !(a.effect instanceof KeyframeEffect) || !a.effect.target)
            return false;
          const target = a.effect.target;
          const start = a.currentTime;
          const duration = Number(a.effect.getComputedTiming().duration);
          a.currentTime = 0.1 * duration;
          const before = getComputedStyle(target).transform;
          a.currentTime = 0.9 * duration;
          const after = getComputedStyle(target).transform;
          a.currentTime = start;
          return before !== after;
        }),
      ).toBe(true);
      await page.clock.fastForward(1700);
      for (const key of "123") {
        await page.keyboard.press(key);
        expect(
          await image.evaluate(
            (el, a) => !!a && el.getAnimations().includes(a),
            camera,
          ),
        ).toBe(true);
      }
      await expect(page.locator("#count")).toHaveText("残り 9 G");
      await page.clock.fastForward(1699);
      await expect(stage).toHaveAttribute("data-shot", first);
      await page.clock.fastForward(1);
      const next = await shot(page, other);
      expect(
        await next.evaluate((el) =>
          el
            .getAnimations()
            .some(
              (a) =>
                a.effect instanceof KeyframeEffect &&
                a.effect.getKeyframes().some((f) => "opacity" in f),
            ),
        ),
      ).toBe(true);
      await page.clock.fastForward(3400);
      await shot(page, "duet");
      await page.clock.fastForward(3400);
      await shot(page, first);
      await expect(page.locator("#backdrop video")).toHaveCount(0);
      await expect(page.locator("#count")).toHaveText("残り 9 G");
      await expect(page.locator("#games")).toHaveText("82");
    },
  );
}

test("メニュー・画面非表示で残り時間を止め、視差軽減・演出オフでは静止画を保つ", async ({
  page,
}) => {
  await load(page);
  const stage = page.locator(deck);
  const first = await shot(page, "drum");
  await page.clock.fastForward(2600);
  const freeze = async () => {
    await expect(stage).toHaveAttribute("data-state", "paused");
    await expect(first).toHaveCSS("animation-play-state", /paused/);
    await page.clock.fastForward(10000);
    await expect(stage).toHaveAttribute("data-shot", "drum");
  };
  await page.click("#menu");
  await freeze();
  await page.click("#ok");
  await expect(stage).toHaveAttribute("data-state", "running");
  for (const hidden of [true, false]) {
    await page.evaluate((value) => {
      Object.defineProperty(document, "hidden", { value, configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
    if (hidden) await freeze();
  }
  await page.clock.fastForward(800);
  await shot(page, "guitar");
  const still = async () => {
    await expect(stage).toHaveAttribute("data-state", "still");
    const picture = await stage.getAttribute("data-shot");
    await page.clock.fastForward(12000);
    await expect(stage).toHaveAttribute("data-shot", picture!);
    await expect(stage.locator("img")).toHaveCSS("animation-name", "none");
  };
  await page.emulateMedia({ reducedMotion: "reduce" });
  await still();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(stage).toHaveAttribute("data-state", "running");
  await page.click("#menu");
  await page.selectOption("#moviesMode", "off");
  await page.click("#ok");
  await still();
  await page.click("#menu");
  await page.selectOption("#moviesMode", "major");
  await page.click("#ok");
  await expect(stage).toHaveAttribute("data-state", "running");
  const before = await stage.getAttribute("data-shot");
  await page.clock.fastForward(3400);
  await expect(stage).not.toHaveAttribute("data-shot", before!);
  const moves = await stage
    .locator("img:last-child")
    .evaluate((el) =>
      el
        .getAnimations()
        .map((a) => (a instanceof CSSAnimation ? a.animationName : "")),
    );
  expect(moves).toEqual(["st-arrive"]);
});

test("先頭の絵がなくても残りを順に表示し、画像が全滅してもATの背景で停止できる", async ({
  page,
}) => {
  await page.route(/st-drum[.]jpg$/, (route) => route.abort());
  await load(page);
  await shot(page, "guitar");
  await page.clock.fastForward(3400);
  await shot(page, "duet");
  await page.route(/st-(?:guitar|duet)[.]jpg$/, (route) => route.abort());
  await page.reload();
  await page.clock.fastForward(10000);
  await expect(page.locator(deck + " img")).toHaveCount(0);
  await expect(page.locator(".lcd")).toHaveCSS(
    "background-image",
    /stage-red[.]jpg/,
  );
  await page.keyboard.press("Space");
  await finish(page);
  await expect(page.locator("#count")).toHaveText("残り 7 G");
});

test("ST背景の読み込み中でも最終ゲームを停止でき、退出後は届いた絵を出さない", async ({
  page,
}) => {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  const files = /st-(?:drum|guitar|duet)[.]jpg$/;
  const requested = page.waitForRequest(files);
  await page.route(files, async (route) => {
    await pending;
    await route.continue();
  });
  try {
    await load(page, "st", 1);
    await requested;
    await expect(page.locator(deck + " img")).toHaveCount(0);
    await expect(page.locator(".lcd")).toHaveCSS(
      "background-image",
      /stage-red[.]jpg/,
    );
    await page.keyboard.press("Space");
    await finish(page);
    await expect(page.locator("#recap")).toBeVisible();
    await page.keyboard.press("Space");
    await expect(page.locator("main")).toHaveAttribute("data-zone", "normal");
    await expect(page.locator(deck)).toHaveCount(0);
  } finally {
    release();
  }
  await page.waitForLoadState();
  await page.clock.fastForward(8000);
  await expect(page.locator(deck)).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(3);
});

test("動き軽減のアンコールは4・7・10G目の有効なレバーだけで静かに切り替える", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await load(page, "st", 10);
  await shot(page, "drum");
  await page.waitForLoadState();
  const stage = page.locator(deck);
  for (let i = 0; i < 10; i++) {
    const expected = ["drum", "guitar", "duet", "drum"][Math.floor(i / 3)];
    await page.keyboard.press("Space");
    await expect(stage).toHaveAttribute("data-shot", expected);
    await expect(stage.locator("img")).toHaveCSS("animation-name", "none");
    await page.clock.fastForward(8000);
    await finish(page);
    await expect(stage).toHaveAttribute("data-shot", expected);
  }
});
