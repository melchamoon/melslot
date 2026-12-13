import { forceNext, openDebug } from "./debug.ts";
import { createSave, expect, test } from "./fixtures.ts";

test("通常4地点で構図とカメラを切り替え、液晶の端やHUDを動かさない", async ({
  page,
}) => {
  await page.goto("/");
  await createSave(page);
  const deck = page.locator("#backdrop");
  for (const [g, picture, pan] of [
    [2, "night", "after-school"],
    [18, "arcade", "arcade-street"],
    [60, "selection", "select-duet"],
    [92, "ready", "last-phrase"],
  ] as const) {
    await page.evaluate((games) => {
      const key = "melslot.v1";
      const data = JSON.parse(localStorage.getItem(key)!);
      data.s.since = data.s.games = games;
      localStorage.setItem(key, JSON.stringify(data));
    }, g);
    await page.reload();
    await expect(deck).toHaveCSS("animation-name", pan);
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
    expect(views[0].dx).not.toBeCloseTo(views.at(-1)!.dx, 3);
    for (const view of views) {
      expect(view.fills).toBe(true);
      expect(view.dx).toBeCloseTo(view.dy, 3);
      expect(view.dx).toBeLessThanOrEqual(1.1);
      expect(view.fixed).toEqual(views[0].fixed);
    }
  }
});

test("高確の第3停止まで同じ動きが続き、メニューと映像の裏では静止する", async ({
  page,
}) => {
  await page.goto("/");
  const deck = page.locator("#backdrop");
  await expect(deck).toHaveCSS("animation-name", "after-school");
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
      () => JSON.parse(localStorage.getItem("melslot.v1")!).s.boost,
    ),
  ).toBeGreaterThan(0);
  const boost = page.locator("#boost");
  await expect(boost).toHaveCSS("animation-name", "scene-badge");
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
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(boost).toHaveCSS("animation-name", "none");
});

test("視差効果を抑えた端末、軽量設定、演出オフ、前兆では通常のカメラが止まる", async ({
  page,
}) => {
  await page.goto("/");
  const deck = page.locator("#backdrop");
  await expect(deck).toHaveCSS("animation-name", "after-school");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(deck).toHaveCSS("animation-name", "none");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(deck).toHaveCSS("animation-name", "after-school");
  for (const mode of ["major", "off", "all"]) {
    await page.click("#menu");
    await page.selectOption("#moviesMode", mode);
    await page.click("#ok");
    await expect(deck).toHaveCSS(
      "animation-name",
      mode === "all" ? "after-school" : "none",
    );
  }
  await forceNext(page, "practice8");
  await page.click("#lowerPanel");
  await expect(page.locator(".spinning")).toHaveCount(3);
  for (const key of "123") await page.keyboard.press(key);
  await expect(deck).toHaveCSS("animation-name", "after-school");
  await page.click("#lowerPanel");
  await expect(page.locator("main")).toHaveAttribute("data-zone", "chance");
  await expect(deck).not.toHaveAttribute("data-camera");
  await expect(deck).toHaveCSS("animation-name", "practice-drum");
  await expect(deck).toHaveCSS("background-image", /practice[.]jpg/);
});
