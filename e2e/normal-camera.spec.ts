import { forceNext, openDebug } from "./debug.ts";
import { createSave, expect, test } from "./fixtures.ts";

test("通常10地点で構図とカメラを切り替え、液晶の端やHUDを動かさない", async ({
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
    await expect(deck).toHaveCSS("animation-name", "daily-drift");
    await expect(deck).toHaveCSS(
      "background-image",
      new RegExp(picture + "[.]jpg"),
    );
    const views = await deck.evaluate(async (art) => {
      await document.fonts.ready;
      const frame = art.parentElement!.getBoundingClientRect();
      const move = art.getAnimations()[0];
      const timing = move.effect!.getComputedTiming();
      const duration = Number(timing.duration);
      move.pause();
      // Sample both ends and the turn, independently of the display's refresh rate.
      return [0, 0.25, 0.5, 0.75, 1].map((t) => {
        move.currentTime = (timing.delay ?? 0) + (t + 2) * duration;
        const view = art.getBoundingClientRect();
        const dx = view.width / frame.width;
        const dy = view.height / frame.height;
        return {
          x: view.x,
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
    expect(views[0].x).not.toBeCloseTo(views.at(-1)!.x, 3);
    expect(views[0].dx).toBeCloseTo(views.at(-1)!.dx, 3);
    for (const view of views) {
      expect(view.fills).toBe(true);
      expect(view.dx).toBeCloseTo(view.dy, 3);
      expect(view.dx).toBeLessThanOrEqual(1.1);
      expect(view.fixed).toEqual(views[0].fixed);
    }
  }
});

test("会話中は同じカメラを保ち、メニューと映像の裏では静止する", async ({
  page,
}) => {
  await page.goto("/");
  const deck = page.locator("#backdrop");
  await expect(deck).toHaveCSS("animation-name", "daily-drift");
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
  await expect(deck).toHaveCSS("animation-play-state", "running");
  await page.click("#menu");
  await expect(deck).toHaveCSS("animation-play-state", "paused");
  await page.click("#ok");
  await expect(deck).toHaveCSS("animation-play-state", "running");
  await samePan();
  await openDebug(page, "films");
  await page.click('[data-preview="live"]');
  await expect(deck).toHaveCSS("animation-play-state", "paused");
  await page.click(".lcd > video");
  await expect(deck).toHaveCSS("animation-play-state", "running");
  await samePan();
});

test("前兆では通常のカメラから練習のカメラに切り替わる", async ({ page }) => {
  await page.goto("/");
  const deck = page.locator("#backdrop");
  await expect(deck).toHaveCSS("animation-name", "daily-drift");
  await forceNext(page, "practice8");
  await page.click("#lowerPanel");
  await expect(page.locator(".spinning")).toHaveCount(3);
  for (const key of "123") await page.keyboard.press(key);
  await expect(deck).toHaveCSS("animation-name", "daily-drift");
  await page.click("#lowerPanel");
  await expect(page.locator("main")).toHaveAttribute("data-zone", "chance");
  await expect(deck).not.toHaveAttribute("data-camera");
  await expect(deck).toHaveCSS("animation-name", "practice-drum");
  await expect(deck).toHaveCSS("background-image", /practice[.]jpg/);
});
