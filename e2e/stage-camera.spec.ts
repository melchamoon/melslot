import { observeConcertShots, readyConcertShots } from "./concert-shots.ts";
import { visibility } from "./visibility.ts";
import type { Locator, Page } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import { expect, test } from "./fixtures.ts";

async function load(page: Page, state: Partial<GameState>) {
  await page.evaluate(
    (s) => {
      window.testSave.setItem(
        "melslot.v3",
        JSON.stringify({ s, sound: false, levels: {} }),
      );
    },
    { ...initial(), games: 80, ...state },
  );
  await page.reload();
}

const rush = { mode: "rush", track: "drum", phase: "main", left: 17 } as const;
const training = (target: 8 | 16): Partial<GameState> => ({
  cue: {
    track: "duo",
    prize: "cz",
    left: 5,
    course: {
      target,
      route: "short",
      marks: [0, 1, 2],
      ...(target === 16 ? { previous: [1, 2, 3, 0, 0, 1, 0, 0] as const } : {}),
    },
  },
});

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await observeConcertShots(page);
  await page.goto("/");
});

// Sample compositor transforms, including the return leg. Check the actual
// edge positions, not just whether a CSS animation has a name.
async function sample(art: Locator) {
  return art.evaluate(async (node) => {
    const screen = node.closest(".lcd")!;
    const frame = screen.getBoundingClientRect();
    await document.fonts.ready;
    // A short, independent entrance of a counter or badge may still be
    // settling on page load. Measure the camera with those effects finished.
    for (const entry of screen.getAnimations({ subtree: true })) {
      if (entry.effect?.getTiming().iterations !== Infinity) entry.finish();
    }
    const motion = node.getAnimations().find((a) => a instanceof CSSAnimation)!;
    const timing = motion.effect!.getComputedTiming();
    const duration = Number(timing.duration);
    motion.pause();
    return [0, 0.25, 0.5, 0.75, 1, 1.4].map((t) => {
      motion.currentTime = (timing.delay ?? 0) + (t + 2) * duration;
      const box = node.getBoundingClientRect();
      const hud = [
        ...screen.querySelectorAll(
          "#stage,#count,#stLamps,#practiceBoard,#songSteps,.lyric,#stStory b,#points",
        ),
      ].map((el) => {
        const b = el.getBoundingClientRect();
        return [b.x, b.y, b.width, b.height];
      });
      return {
        duration,
        full:
          box.left <= frame.left + 0.01 &&
          box.top <= frame.top + 0.01 &&
          box.right >= frame.right - 0.01 &&
          box.bottom >= frame.bottom - 0.01,
        x: box.left,
        zoom: box.width / frame.width,
        dy: box.height / frame.height,
        light: getComputedStyle(node).filter,
        hud,
      };
    });
  });
}

async function cameraFrames(picture: Locator, pan: string, player: boolean) {
  const views = await sample(picture);
  expect(views[0].duration).toBeGreaterThanOrEqual(player ? 5000 : 10000);
  if (pan === "session-pair") {
    expect(views[0].x).not.toBeCloseTo(views[4].x, 3);
    for (const view of views) expect(view.zoom).toBeCloseTo(views[0].zoom, 3);
  } else expect(views[0].zoom).not.toBeCloseTo(views[4].zoom, 3);
  for (const view of views) {
    expect(view.full, pan).toBe(true);
    expect(view.zoom).toBeCloseTo(view.dy, 3);
    expect(view.zoom).toBeLessThan(1.09);
    expect(view.hud).toEqual(views[0].hud);
  }
  return views[0].hud;
}

test("練習2面・楽曲・セッション・RUSH全5カットは絵だけが動き、端と文字は固定", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const now = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  const shots: [Partial<GameState>, string, string][] = [
    [training(8), "practice", "practice-drum"],
    [training(16), "frets", "practice-frets"],
    [
      { cue: { track: "duo", left: 2, prize: "cz" } },
      "backstage",
      "backstage-pair",
    ],
    [{ mode: "cz", left: 4 }, "cz-intro", "session-pair"],
    [{ mode: "cz", left: 4, high: true }, "high-intro", "session-pair"],
    [{ mode: "extra", left: 8 }, "wa-intro", "session-pair"],
    [rush, "stage-red", "red-stage"],
    [{ ...rush, upper: true, track: "guitar" }, "stage-blue", "blue-stage"],
  ];
  const deck = page.locator("#backdrop");
  for (const [s, still, pan] of shots) {
    await load(page, s);
    const player = s.mode === "rush";
    const picture = player
      ? deck.locator(".rush-scenes > img:first-child")
      : deck;
    await expect(picture).toHaveCSS("animation-name", pan);
    const source = new RegExp(
      still + (pan === "session-pair" ? "[.]webp" : "[.]jpg"),
    );
    if (player) await expect(picture).toHaveAttribute("src", source);
    else await expect(deck).toHaveCSS("background-image", source);
    const hud = await cameraFrames(picture, pan, player);
    if (!player) continue;
    await readyConcertShots(page, still, "rush-" + s.track, "rush-band");
    for (const cut of ["rush-" + s.track, "rush-band"]) {
      await page.clock.fastForward(4000);
      const next = deck.locator('.rush-scenes img[data-shot="' + cut + '"]');
      await expect(next).toBeVisible();
      expect(await cameraFrames(next, cut, true)).toEqual(hud);
    }
  }
});

test("停止と手動BETでリセットせず、設定や裏画面では照明ごと一時停止", async ({
  page,
}) => {
  const now = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  await load(page, { ...rush });
  const deck = page.locator("#backdrop");
  const picture = deck.locator(".rush-scenes > img:first-child");
  await expect(picture).toHaveCSS("animation-name", "red-stage");
  const motion = await picture.evaluateHandle(
    (node) => node.getAnimations()[0],
  );
  const sameMotion = async () => {
    expect(
      await picture.evaluate(
        (node, a) => node.getAnimations().includes(a),
        motion,
      ),
    ).toBe(true);
  };
  const paused = async (yes: boolean) => {
    const state = yes ? "paused" : "running";
    await expect(picture).toHaveCSS("animation-play-state", state);
    expect(
      await deck.evaluate(
        (el) => getComputedStyle(el, "::before").animationPlayState,
      ),
    ).toBe(state);
    await sameMotion();
  };
  for (const key of ["b", "Space", "1", "2", "3", "b"]) {
    await page.keyboard.press(key);
    await sameMotion();
  }
  await expect(page.locator("#games")).toHaveText("81");
  await page.click("#menu");
  await paused(true);
  await page.click("#ok");
  await paused(false);
  for (const hidden of [true, false]) {
    await visibility(page, hidden);
    await paused(hidden);
  }
  await load(page, rush);
  await expect(picture).toHaveCSS("animation-name", "red-stage");
});
