import { forceNext, openDebug } from "./debug.ts";
import { createSave, expect, test } from "./fixtures.ts";

const pan = "daily-sweep, daily-sway";
const running = "running, running";

test("通常10地点で構図とカメラを切り替え、止まる瞬間も液晶の端も見せず、HUDを動かさない", async ({
  page,
}) => {
  await page.goto("/");
  await createSave(page);
  const deck = page.locator("#backdrop");
  for (const [place, picture] of [
    ["night", "daily-school"],
    ["arcade", "arcade"],
    ["duo", "daily-mel-room"],
    ["walk", "daily-walk"],
    ["diner", "daily-diner"],
    ["instruments", "daily-instruments"],
    ["records", "daily-records"],
    ["store", "daily-store"],
    ["river", "daily-river"],
    ["outing", "daily-outing"],
  ] as const) {
    await page.evaluate((venue) => {
      const key = "melslot.v3";
      const data = JSON.parse(window.testSave.getItem(key)!);
      data.s.since = data.s.games = 2;
      data.s.daily = { place: venue, remaining: 40, pending: false };
      window.testSave.setItem(key, JSON.stringify(data));
    }, place);
    await page.reload();
    await expect(deck).toHaveCSS("animation-name", pan);
    await expect(deck).toHaveCSS(
      "background-image",
      new RegExp(picture + "[.]jpg"),
    );
    const views = await deck.evaluate(async (art) => {
      await document.fonts.ready;
      const frame = art.parentElement!.getBoundingClientRect();
      const moves = art.getAnimations();
      const duration = Number(moves[0].effect!.getComputedTiming().duration);
      for (const move of moves) move.pause();
      // Follow a whole round trip, independently of the display's refresh rate.
      return Array.from({ length: 17 }, (_, i) => {
        for (const move of moves) move.currentTime = (2 + i / 8) * duration;
        const view = art.getBoundingClientRect();
        const dx = view.width / frame.width;
        const dy = view.height / frame.height;
        return {
          x: (view.x / frame.width) * 100,
          y: (view.y / frame.width) * 100,
          duration,
          dx,
          dy,
          fills:
            view.left <= frame.left &&
            view.top <= frame.top &&
            view.right >= frame.right &&
            view.bottom >= frame.bottom,
          fixed: [
            ...document.querySelectorAll("#stage,#count,.lyric,.bay"),
          ].map((el) => {
            const box = el.getBoundingClientRect();
            return [box.x, box.y, box.width, box.height];
          }),
        };
      });
    });
    expect(views[0].duration).toBeGreaterThanOrEqual(12000);
    expect(views[0].duration).toBeLessThanOrEqual(30000);
    expect(views[0].x).toBeCloseTo(views.at(-1)!.x, 3);
    for (const [i, view] of views.entries()) {
      expect(view.fills).toBe(true);
      expect(view.dx).toBeCloseTo(view.dy, 3);
      expect(view.dx).toBeCloseTo(1.12, 3);
      expect(view.fixed).toEqual(views[0].fixed);
      if (!i) continue;
      // Two seconds apart. The sway alone carries the turn, at 0.55% of the width.
      const last = views[i - 1];
      expect(Math.hypot(view.x - last.x, view.y - last.y)).toBeGreaterThan(0.5);
    }
  }
});

test("会話中は同じカメラを保ち、メニューと映像の裏では静止する", async ({
  page,
}) => {
  await page.goto("/");
  const deck = page.locator("#backdrop");
  await expect(deck).toHaveCSS("animation-name", pan);
  const camera = await deck.evaluateHandle((el) => el.getAnimations()[0]);
  const samePan = async () => {
    expect(
      await camera.evaluate((a) =>
        document.querySelector("#backdrop")!.getAnimations().includes(a),
      ),
    ).toBe(true);
  };
  await forceNext(page, "boost");
  await page.click("#lowerPanel");
  await expect(page.locator(".spinning")).toHaveCount(3);
  for (const key of "123") {
    await page.keyboard.press(key);
    await samePan();
  }
  expect(
    await page.evaluate(
      () => JSON.parse(window.testSave.getItem("melslot.v3")!).s.boost,
    ),
  ).toBeGreaterThan(0);
  await expect(page.locator("#boost")).toHaveCount(0);
  await expect(page.locator(".lyric")).toBeVisible();
  await expect(deck).toHaveCSS("animation-play-state", running);
  await page.click("#menu");
  await expect(deck).toHaveCSS("animation-play-state", "paused");
  await page.click("#ok");
  await expect(deck).toHaveCSS("animation-play-state", running);
  await samePan();
  await openDebug(page, "films");
  await page.click('[data-preview="live"]');
  await expect(deck).toHaveCSS("animation-play-state", "paused");
  await page.click(".lcd > video");
  await expect(deck).toHaveCSS("animation-play-state", running);
  await samePan();
});

test("前兆では通常のカメラから練習のカメラに切り替わる", async ({ page }) => {
  await page.goto("/");
  const deck = page.locator("#backdrop");
  await expect(deck).toHaveCSS("animation-name", pan);
  await forceNext(page, "practice8");
  await page.click("#lowerPanel");
  await expect(page.locator(".spinning")).toHaveCount(3);
  for (const key of "123") await page.keyboard.press(key);
  await expect(deck).toHaveCSS("animation-name", pan);
  await page.click("#lowerPanel");
  await expect(page.locator("main")).toHaveAttribute("data-zone", "chance");
  await expect(deck).not.toHaveAttribute("data-camera");
  await expect(deck).toHaveCSS("animation-name", "practice-drum");
  await expect(deck).toHaveCSS("background-image", /practice[.]jpg/);
});
