import type { Locator, Page } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import type { GameState, HoldStory } from "../src/engine/types.ts";
import { expect, test } from "./fixtures.ts";

async function load(page: Page, state: Partial<GameState>) {
  await page.evaluate(
    (s) => {
      localStorage.setItem(
        "melslot.v1",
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
          "#stage,#count,#skills,#practiceBoard,#songSteps,.lyric,#stStory b,#points",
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
  expect(views[0].zoom).not.toBeCloseTo(views[4].zoom, 3);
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
    [{ mode: "cz", left: 4 }, "session", "session-pair"],
    [{ mode: "extra", left: 8 }, "wagakki", "wagakki-pair"],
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
    const source = new RegExp(still + "[.]jpg");
    if (player) await expect(picture).toHaveAttribute("src", source);
    else await expect(deck).toHaveCSS("background-image", source);
    const hud = await cameraFrames(picture, pan, player);
    if (!player) continue;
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
  await load(page, { ...rush, manualBet: true });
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
  for (const key of ["Space", "Space", "1", "2", "3", "Space"]) {
    await page.keyboard.press(key);
    await sameMotion();
  }
  await expect(page.locator("#games")).toHaveText("81");
  await page.click("#menu");
  await paused(true);
  await page.click("#ok");
  await paused(false);
  for (const hidden of [true, false]) {
    await page.evaluate((value) => {
      Object.defineProperty(document, "hidden", { configurable: true, value });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
    await paused(hidden);
  }
  for (const mode of ["major", "off", "all"] as const) {
    await load(page, { ...rush, moviesMode: mode });
    await expect(picture).toHaveCSS(
      "animation-name",
      mode === "all" ? "red-stage" : "none",
    );
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(picture).toHaveCSS("animation-name", "none");
});

test("動き軽減の4G目で旧2Gのストーリーに入っても、残りGが進む前の再読込で前の絵に戻らない", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await load(page, {
    ...rush,
    left: 47,
    hold: { left: 2, part: 0, prize: "" },
  });
  const stage = page.locator(".rush-scenes");
  await expect(stage).toHaveAttribute("data-shot", "rush-drum");
  await page.keyboard.press("Space");
  await expect(stage).toHaveAttribute("data-shot", "rush-drum");
  await expect(page.locator("#stStory[data-step='1']")).toBeVisible();
  for (const key of "123") await page.keyboard.press(key);
  await expect(page.locator("#games")).toHaveText("81");
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("melslot.v1")!).s,
    ),
  ).toMatchObject({
    games: 81,
    left: 47,
    spin: null,
    hold: { total: 2, left: 1 },
  });

  // On reload only the previous shot is ready at the usual 900 ms
  // deadline. A static camera must not commit to it for three games.
  const now = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  const solo = /rush-drum[.]jpg$/;
  const request = page.waitForRequest(solo);
  await page.route(/rush-(?:drum|band)[.]jpg$/, async (route) => {
    await pending;
    await route.continue();
  });
  try {
    await page.reload({ waitUntil: "domcontentloaded" });
    await request;
    await expect(stage).toHaveAttribute("data-state", "still");
    await expect(page.locator("#stStory[data-step='1']")).toBeVisible();
    await page.clock.fastForward(1000);
    await expect(stage.locator("img")).toHaveCount(0);
  } finally {
    release();
  }
  await page.waitForLoadState();
  await expect(stage).toHaveAttribute("data-shot", "rush-drum");
  await expect(page.locator("#stStory[data-step='1']")).toBeVisible();
});

test("STの3話の寄りは演目ごと。結果の絵と裏の3枚は動かさない", async ({
  page,
}) => {
  const art = page.locator("#stStory > img.ready");
  const deck = page.locator("#backdrop");
  const times = new Set<number>();
  for (const story of ["count", "answer", "unison"] as HoldStory[]) {
    const s = {
      ...rush,
      phase: "st",
      left: 5,
      hold: { left: 2, total: 3, story, prize: "", part: 0 },
    } as const;
    await load(page, s);
    await expect(deck).toHaveCSS("animation-name", "none");
    await expect(page.locator(".st-scenes")).toHaveAttribute(
      "data-state",
      "paused",
    );
    await expect(art).toHaveCSS("animation-name", "story-focus");
    await page.click("#menu");
    await expect(art).toHaveCSS("animation-play-state", "paused");
    await page.click("#ok");
    await expect(art).toHaveCSS("animation-play-state", "running");
    const shots = await sample(art);
    times.add(shots[0].duration);
    expect(shots[0].light).not.toBe(shots[4].light);
    expect(shots[4].zoom).toBeGreaterThan(shots[0].zoom);
    expect(shots[4].zoom).toBeLessThan(1.025);
    for (const shot of shots) expect(shot.hud).toEqual(shots[0].hud);
  }
  expect(times.size).toBe(3);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(art).toHaveCSS("animation-name", "none");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await load(page, {
    ...rush,
    resultNotice: { won: false, kind: "hold", story: "unison" },
  });
  await expect(page.locator("#failure")).toBeVisible();
  await expect(deck.locator(".rush-scenes")).toHaveAttribute(
    "data-state",
    "paused",
  );
  await expect(page.locator("#stStory > img")).toHaveCSS(
    "animation-name",
    "none",
  );
});

test("物語の途中の各停止で画角を戻さず、最終煽りで元の寄りに合流する", async ({
  page,
}) => {
  await load(page, {
    ...rush,
    phase: "st",
    left: 6,
    hold: { left: 2, total: 3, story: "answer", prize: "", part: 0 },
  });
  const image = page.locator("#stStory > img.ready");
  await expect(image).toHaveCSS("animation-name", "story-focus");
  const track = await image.evaluateHandle((el) =>
    el.getAnimations().find((a) => a instanceof CSSAnimation),
  );
  for (const key of ["Space", "1", "2", "3", "Space"]) {
    await page.keyboard.press(key);
    expect(
      await image.evaluate(
        (el, m) => !!m && el.getAnimations().includes(m),
        track,
      ),
    ).toBe(true);
  }
  await expect(page.locator("#stStory")).toHaveAttribute("data-step", "final");
  const end = await image.evaluate((el) => {
    for (const entry of el.parentElement!.getAnimations({ subtree: true })) {
      if (entry.effect?.getTiming().iterations !== Infinity) entry.finish();
    }
    const style = getComputedStyle(el);
    return {
      zoom: new DOMMatrix(style.transform).a,
      scale: Number(style.scale),
    };
  });
  expect(end.zoom).toBeCloseTo(1.098, 3);
  expect(end.scale).toBeCloseTo(1, 3);
});
