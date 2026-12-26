import { afterSkillIntro } from "./save.ts";
import type { Page, TestInfo } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import { forceDetails } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { fixTalks, talkRolls } from "./talks.ts";

const shot = ".lcd > #cueShot";
const lyric = ".lcd > .lyric";
const lever = (page: Page) => page.keyboard.press("Space");
async function stop(page: Page, keys = "123") {
  for (const key of keys) await page.keyboard.press(key);
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  const now = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  await page.goto("/");
});

async function load(page: Page, talk: string, values: Partial<GameState> = {}) {
  if (talk) await fixTalks(page, talkRolls("daily.invite." + talk));
  // On a holiday the shared invitations come without their pictures.
  const daily = { place: "night", remaining: 40, pending: false } as const;
  const s = {
    ...initial(daily),
    at: 1,
    since: 50,
    skills: afterSkillIntro(),
    games: 1200,
    ...values,
  };
  await page.evaluate(
    (state) =>
      window.testSave.setItem(
        "melslot.v3",
        JSON.stringify({ s: state, sound: false, levels: {} }),
      ),
    s,
  );
  await page.reload();
  // A lever pulled before the first paint counts as a restored picture.
  await expect(page.locator("#startupLoading")).toHaveCount(0);
}

async function picture(page: Page, kind: string, beat: string) {
  const surface = page.locator(shot);
  await expect(surface).toHaveAttribute("data-kind", kind);
  await expect(surface).toHaveAttribute("data-beat", beat);
  await expect(surface).toHaveAttribute("aria-hidden", "true");
  await expect(surface).toHaveCSS("pointer-events", "none");
  await expect(surface).toHaveText("");
  const image = surface.locator("img");
  await expect(image).toHaveAttribute(
    "src",
    new RegExp("cue-" + kind + "[.]jpg$"),
  );
  expect(
    await image.evaluate((el) =>
      el instanceof HTMLImageElement ? el.naturalWidth : 0,
    ),
  ).toBeGreaterThan(800);
  await expect(page.locator(lyric)).toBeVisible();
  expect(
    await surface.evaluate((frame) => {
      const lcd = frame.parentElement!;
      const depth = (el: Element) =>
        Number.parseInt(getComputedStyle(el).zIndex) || 0;
      const labels = lcd.querySelectorAll(
        ":scope > :is(#count, #stage, .lyric)",
      );
      return (
        lcd.firstElementChild === frame &&
        depth(lcd.querySelector("#backdrop")!) < depth(frame) &&
        labels.length === 3 &&
        Array.from(labels).every((label) => depth(frame) <= depth(label))
      );
    }),
  ).toBe(true);
  return surface;
}

async function restored(page: Page, kind: string, beat: string) {
  await page.reload();
  const frame = await picture(page, kind, beat);
  expect(
    await frame.evaluate((el) => el.getAnimations({ subtree: true }).length),
  ).toBe(0);
}

// Pin the picture and the incoming reply independently of touch and game clocks.
async function sample(page: Page, info: TestInfo, ms: number) {
  const lcd = page.locator(".lcd");
  const { name, look } = await lcd.evaluate((box, elapsed) => {
    const frame = box.querySelector<HTMLElement>("#cueShot")!;
    for (const effect of box.getAnimations({ subtree: true })) {
      effect.pause();
      effect.currentTime = elapsed;
    }
    return {
      name: frame.dataset.kind + "-" + frame.dataset.beat,
      look: [
        getComputedStyle(frame).clipPath,
        getComputedStyle(frame).opacity,
        getComputedStyle(frame.querySelector("img")!).transform,
      ].join(),
    };
  }, ms);
  await lcd.screenshot({ path: info.outputPath(name + "-" + ms + ".png") });
  return look;
}

test("音の正体を返すまで元の景色。三停止、BET、再読込では開き直さず次の会話に残さない", async ({
  page,
}, info) => {
  await load(page, "footstep");
  await page.keyboard.press("b");
  await expect(page.locator(shot)).toHaveCount(0);
  await lever(page);
  await expect(page.locator(lyric)).toHaveText("今の音、聞こえた？");
  await stop(page);
  await page.keyboard.press("b");
  await expect(page.locator(shot)).toHaveCount(0);
  await lever(page);
  await expect(page.locator(lyric)).toHaveText("うん、タッ、タタン！");
  const frame = await picture(page, "listen", "show");
  await expect(frame).toHaveAttribute("data-arrive", "");
  await expect(page.locator(".spinning")).toHaveCount(3);
  const gap = await sample(page, info, 115);
  expect(await sample(page, info, 510)).not.toBe(gap);
  await stop(page);
  await page.keyboard.press("b");
  await expect(page.locator(".spinning")).toHaveCount(0);
  await restored(page, "listen", "show");
  await lever(page);
  await expect(page.locator(shot)).toHaveCount(0);
  await expect(page.locator(lyric)).toHaveText("あ、めるの足だ。");
  await expect(page.locator(".spinning")).toHaveCount(3);
});

test("差し出した手を次の返事まで同じ絵でつなぐ。次のレバーまで特訓場は出ない", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await load(page, "hands", { since: 300 });
  await lever(page);
  await expect(page.locator(lyric)).toHaveText("ナギ、手、冷たくない？");
  await expect(page.locator(shot)).toHaveCount(0);
  await stop(page, "1");
  const frame = await picture(page, "hands", "show");
  await expect(page.locator(".spinning")).toHaveCount(2);
  await expect(page.locator(lyric)).toHaveText("私の手、貸そうか？");
  await sample(page, info, 470);
  await frame.evaluate((el) => el.setAttribute("data-original", ""));
  await stop(page, "23");
  await lever(page);
  await expect(page.locator(lyric)).toHaveText("あったかい。ありがと！");
  await picture(page, "hands", "show");
  await expect(frame).toHaveAttribute("data-original", "");
  await sample(page, info, 640);
  await stop(page);
  await expect(page.locator("#trainingRoom")).toBeHidden();
  await restored(page, "hands", "show");
  await lever(page);
  await expect(page.locator(shot)).toHaveCount(0);
  await expect(page.locator("#trainingRoom")).toBeVisible();
  await stop(page, "2");
  await expect(page.locator(".scene-cut")).toHaveCount(0);
});

test("落とした？の答えは2停止まで絵で先に言わない", async ({ page }, info) => {
  await load(page, "stick");
  await lever(page);
  await stop(page);
  await lever(page);
  await stop(page, "1");
  await expect(page.locator(lyric)).toHaveText("えっ、落とした？");
  await expect(page.locator(shot)).toHaveCount(0);
  await stop(page, "3");
  await expect(page.locator(lyric)).toHaveText("あ、髪に挟んでた！");
  await picture(page, "stick", "show");
  await expect(page.locator(".spinning")).toHaveCount(1);
  await sample(page, info, 339);
  await restored(page, "stick", "show");
  await stop(page, "2");
  await lever(page);
  await expect(page.locator(shot)).toHaveCount(0);
});

test("夜の公園は二人の掛け声で寄り、次の一言まで同じ絵でつなぐ。二人分の吹き出しを保持", async ({
  page,
}, info) => {
  await load(page, "", { since: 22 });
  await forceDetails(page, "park", {
    gate: "101",
    left: "1",
    destination: "normal",
    tone: "special",
  });
  await lever(page);
  await expect(page.locator(shot)).toHaveCount(0);
  await stop(page, "1");
  await picture(page, "park", "count");
  await expect(page.locator(lyric + " img")).toHaveCount(2);
  await expect(page.locator(".scene-cut")).toHaveCount(0);
  await sample(page, info, 610);
  await restored(page, "park", "count");
  await stop(page, "2");
  const frame = await picture(page, "park", "reply");
  await expect(frame).not.toHaveAttribute("data-arrive", "");
  await sample(page, info, 460);
  await stop(page, "3");
  await restored(page, "park", "reply");
  await lever(page);
  await expect(page.locator(shot)).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(3);
});

test("遅い絵を待たずに止める。話が進めば古い絵が読み込めても出てこない", async ({
  page,
}) => {
  const url = "**/assets/cue-stick.jpg";
  let deliver!: () => void;
  const pending = new Promise<void>((resolve) => {
    deliver = resolve;
  });
  await page.route(url, async (route) => {
    await pending;
    await route.continue();
  });
  // Route before reloading the fixture, so neither a warm image nor an
  // early request from the restored page can bypass the delayed response.
  const request = page.waitForRequest(url);
  try {
    await load(page, "stick");
    await lever(page);
    await expect(page.locator(lyric)).toHaveText("スティック、一本しかない！");
    await request;
    await stop(page);
    await lever(page);
    await stop(page, "13");
    await expect(page.locator(lyric)).toHaveText("あ、髪に挟んでた！");
    await expect(page.locator(shot)).toHaveCount(0);
    await stop(page, "2");
    await lever(page);
    await expect(page.locator(lyric)).toHaveText(
      "ふふっ。安心したし、ひと休み。",
    );
  } finally {
    deliver();
  }
  await page.evaluate(async () => {
    const old = new Image();
    old.src = new URL("assets/cue-stick.jpg", document.baseURI).href;
    await old.decode();
  });
  await page.clock.fastForward(1400);
  await expect(page.locator(shot)).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(3);
});

test("端末で動きを減らしていても差し込み絵を表示する", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (r) => {
    if (/assets\/cue-/.test(r.url())) requests.push(r.url());
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await load(page, "hands", { since: 300 });
  await lever(page);
  await stop(page, "3");
  const frame = await picture(page, "hands", "show");
  await expect(frame).toHaveAttribute("data-arrive", "");
  expect(requests.some((url) => url.endsWith("/cue-hands.jpg"))).toBe(true);
});

test("白線の途中の絵が欠けても最初の絵を保ち、靴の場面から再開できる", async ({
  page,
}) => {
  await page.route("**/talk-walk-line-2.jpg", (route) => route.abort());
  await fixTalks(page, talkRolls("walk.white-line", 0.999, "bridge"));
  await load(page, "", {
    since: 9,
    games: 9,
    daily: {
      place: "walk",
      remaining: 40,
      pending: false,
      outing: { art: "bridge", next: ["town"], remaining: 0 },
    },
  });
  await lever(page);
  await expect(page.locator(shot)).toHaveAttribute("data-art", "walk-line-1");
  await stop(page, "12");
  await expect(page.locator(lyric)).toContainText("切れてる");
  await expect(page.locator(".cue-shot-under")).toHaveAttribute(
    "data-art",
    "walk-line-1",
  );
  await stop(page, "3");
  await expect(page.locator(shot)).toHaveAttribute("data-art", "walk-line-3");
  await page.reload();
  await expect(page.locator(shot)).toHaveAttribute("data-art", "walk-line-3");
  await expect(page.locator(shot)).not.toHaveAttribute("data-arrive", "");
  await lever(page);
  await expect(page.locator(shot)).toHaveCount(0);
  await expect(page.locator(".cue-shot-under")).toHaveCount(0);
});

// The settings that decide where the bubble sits and how it wraps.
async function placement(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  return page.locator(lyric).evaluate((box) => {
    const { left, right, bottom, maxWidth, fontSize } = getComputedStyle(box);
    return [left, right, bottom, maxWidth, fontSize].join();
  });
}

// Each picture with the stops that lead to its line from the one before.
for (const { talk, place, arts } of [
  {
    talk: "diner.potato",
    place: "diner",
    arts: [
      ["potato-reach", ""],
      ["potato-caught", "12"],
    ],
  },
  { talk: "diner.ketchup", place: "diner", arts: [["diner-ketchup", ""]] },
  {
    talk: "walk.white-line",
    place: "walk",
    arts: [
      ["walk-line-1", ""],
      ["walk-line-2", "12"],
      ["walk-line-3", "3"],
    ],
  },
] as const)
  test(
    "絵の読み込みを待つ間も吹き出しを動かさない " + talk,
    async ({ page }) => {
      const gates = new Map<string, () => void>();
      for (const [art] of arts) {
        const pending = new Promise<void>((resolve) => {
          gates.set(art, resolve);
        });
        await page.route("**/talk-" + art + ".jpg", async (route) => {
          await pending;
          await route.continue();
        });
      }
      await fixTalks(page, talkRolls(talk, 0.999));
      await load(page, "", {
        since: 9,
        games: 9,
        daily: { place, remaining: 40, pending: false },
      });
      await lever(page);
      try {
        for (const [art, keys] of arts) {
          await stop(page, keys);
          await expect(page.locator(lyric)).not.toBeEmpty();
          await expect(page.locator(shot)).toHaveCount(0);
          const before = await placement(page);
          gates.get(art)!();
          await expect(page.locator(shot)).toHaveAttribute("data-art", art);
          expect.soft(await placement(page), art).toBe(before);
        }
      } finally {
        for (const open of gates.values()) open();
      }
    },
  );
