import { addSaveInitScript } from "./save-script.ts";
import type { Page } from "@playwright/test";
import { initial, start, stop } from "../src/engine/game.ts";
import type { Instrument } from "../src/engine/types.ts";
import { acceptAward, pauseAwardClock } from "./award-controls.ts";
import { enterBonus } from "./bonus-entry.ts";
import { forceDetails, forceNext } from "./debug.ts";
import { heldScreenshot } from "./held-screenshot.ts";
import { expect, pullLever, test } from "./fixtures.ts";
import { diagnose } from "./diagnostics.ts";

declare global {
  interface Window {
    stageFilmLog?: unknown[];
  }
}

// WebKit once kept the duet at currentTime 0 while unpaused. Keep the
// loop's media events to tell a product seek from a stalled decoder.
async function recordFilm(page: Page) {
  await page.addInitScript(() => {
    const log: unknown[] = (window.stageFilmLog = []);
    const types = [
      "loadeddata",
      "play",
      "playing",
      "waiting",
      "stalled",
      "suspend",
      "seeking",
      "seeked",
      "pause",
      "ratechange",
      "emptied",
      "error",
    ];
    for (const type of types)
      document.addEventListener(
        type,
        (event) => {
          const v = event.target;
          if (!(v instanceof HTMLVideoElement)) return;
          if (!v.classList.contains("stageFilm")) return;
          log.push([
            Math.round(performance.now()),
            type,
            v.dataset.angle,
            Math.round(v.currentTime * 1000) / 1000,
            v.readyState,
            v.playbackRate,
          ]);
          if (log.length > 200) log.shift();
        },
        true,
      );
  });
  diagnose("film", (target) =>
    target.evaluate(() => {
      const v = document.querySelector<HTMLVideoElement>(
        "#backdrop .stageFilm",
      );
      const ranges = (r?: TimeRanges) =>
        r ? [...Array(r.length)].map((_, i) => [r.start(i), r.end(i)]) : [];
      return {
        now: Math.round(performance.now()),
        events: window.stageFilmLog,
        player: v && {
          angle: v.dataset.angle,
          paused: v.paused,
          seeking: v.seeking,
          currentTime: v.currentTime,
          playbackRate: v.playbackRate,
          readyState: v.readyState,
          networkState: v.networkState,
          buffered: ranges(v.buffered),
          played: ranges(v.played),
          // Frames separate a stalled decoder from a stalled clock.
          frames: v.getVideoPlaybackQuality?.().totalVideoFrames,
          dropped: v.getVideoPlaybackQuality?.().droppedVideoFrames,
        },
      };
    }),
  );
}

async function entry(page: Page, track: Instrument) {
  const s = initial();
  s.track = track;
  enterBonus(s, "bonus");
  s.left = 61;
  expect(start(s, "bell", () => 0)).toBe(true);
  for (const i of s.spin!.nav!) expect(stop(s, i)).toBe(true);
  expect(s.left).toBe(46);
  await addSaveInitScript(
    page,
    (data) => {
      if (!localStorage.getItem("melslot.v3"))
        window.testSave.setItem(
          "melslot.v3",
          JSON.stringify({ s: data, levels: {}, sound: false }),
        );
    },
    s,
  );
  // The test holds the initial movie request until after the first assertion.
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.locator("main")).toHaveAttribute("data-mode", "bonus");
  await forceNext(page, "bell");
  await page.click("#lowerPanel");
  await expect(page.locator("#awardArt")).toBeHidden();
}

async function expectStage(page: Page, angle: string) {
  const lcd = page.locator(".lcd");
  const name = "stage-" + angle + ".webp";
  await expect(lcd).toHaveCSS("background-image", new RegExp(name));
  const dimensions = await lcd.evaluate(async (el) => {
    const still = new Image();
    still.src = getComputedStyle(el).backgroundImage.slice(5, -2);
    await still.decode();
    return [still.naturalWidth, still.naturalHeight];
  });
  expect(dimensions).toEqual([960, 540]);
  await expect(page.locator("#bonusResult")).toBeHidden();
  await expect(page.locator(".scene-cut")).toHaveCount(0);
}

async function blockLoop(page: Page, angle: string) {
  let release!: () => void;
  const ready = new Promise<void>((done) => {
    release = done;
  });
  await page.route("**/assets/stage-" + angle + ".mp4", async (route) => {
    await ready;
    await route.continue();
  });
  return release;
}

const stops = async (page: Page) => {
  for (let i = 0; i < 3; i++) await page.click("#lowerPanel");
};

test("確定明けとカメラ切替で動画が遅れても演奏を保ち、実際の終了時だけ結果を出す", async ({
  page,
}, info) => {
  await recordFilm(page);
  const drum = await blockLoop(page, "drum");
  const duo = await blockLoop(page, "duo");
  const lcd = page.locator(".lcd");
  const player = page.locator("#backdrop .stageFilm");
  try {
    await entry(page, "drum");
    await expectStage(page, "drum");
    await expect(player).toHaveCSS("opacity", "0");
    await heldScreenshot(lcd, info.outputPath("loading-drum.png"));
    drum();
    await expect(player).toHaveCSS("opacity", "1");

    await stops(page);
    await expectStage(page, "duo");
    await expect(player).toHaveAttribute("data-angle", "duo");
    await expect(player).toHaveCSS("opacity", "0");
    const still = page.locator("#backdrop canvas.stage-still");
    await expect(still).toBeVisible();
    await heldScreenshot(lcd, info.outputPath("solo-to-duo.png"));
    duo();
    await expect(player).toHaveCSS("opacity", "1");
    await expect(still).toHaveCount(0);
  } finally {
    drum();
    duo();
  }

  const duoVideo = await player.elementHandle();
  for (let i = 0; i < 3; i++) {
    await forceNext(page, "bell");
    await page.click("#lowerPanel");
    await expectStage(page, "duo");
    await stops(page);
  }
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "bet",
  );
  await expect(page.locator("#bonusResult")).toBeHidden();
  expect(await duoVideo.evaluate((video) => video.isConnected)).toBe(true);
  await expect(player).toHaveJSProperty("paused", false);
  const time = await player.evaluate(
    (video: HTMLVideoElement) => video.currentTime,
  );
  await expect(player).not.toHaveJSProperty("currentTime", time);
  await page.click("#lowerPanel");
  await expect(page.locator("#bonusResult")).toBeVisible();
  await expect(player).toHaveCount(0);
  await expect(page.locator("#backdrop canvas")).toHaveCount(0);
});

test("動画エラーと復帰の下絵は同じ奏者のライブ", async ({ page }) => {
  await page.route("**/assets/stage-*.mp4", (route) => route.abort());
  await entry(page, "guitar");
  const movie = page.locator("#backdrop video");
  await expect(movie).toHaveCount(0);
  await expectStage(page, "guitar");
  await page.reload();
  await expect(movie).toHaveCount(0);
  await expectStage(page, "guitar");
  await stops(page);
  await expectStage(page, "duo");
  await expect(movie).toHaveCount(0);
});

async function expectSoloFrame(page: Page) {
  const still = page.locator("#backdrop canvas.stage-still");
  await expect(still).toBeVisible();
  // A canvas element alone is insufficient: drawImage can lose its source
  // during a seek. Check a small, downsampled copy for actual, opaque art.
  const frame = await still.evaluate((canvas: HTMLCanvasElement) => {
    const copy = document.createElement("canvas");
    copy.width = 16;
    copy.height = 9;
    const brush = copy.getContext("2d")!;
    brush.drawImage(canvas, 0, 0, copy.width, copy.height);
    const { data } = brush.getImageData(0, 0, copy.width, copy.height);
    return {
      size: [canvas.width, canvas.height],
      alpha: Math.min(...data.filter((_, i) => i % 4 === 3)),
      peak: Math.max(...data.filter((_, i) => i % 4 !== 3)),
    };
  });
  expect(frame.size).toEqual([960, 540]);
  expect(frame.alpha).toBe(255);
  expect(frame.peak).toBeGreaterThan(64);
}

for (const fault of ["seeking", "detached"] as const) {
  test("第3停止と同期補正が重なってもソロを保持 " + fault, async ({ page }) => {
    const duo = await blockLoop(page, "duo");
    const player = page.locator("#backdrop .stageFilm");
    try {
      await entry(page, "guitar");
      await expect(player).toHaveCSS("opacity", "1");
      await page.keyboard.press("1");
      await page.keyboard.press("2");
      await player.evaluate((video: HTMLVideoElement, state) => {
        if (state === "seeking") {
          Object.defineProperties(video, {
            seeking: { value: true },
            readyState: { value: HTMLMediaElement.HAVE_METADATA },
          });
          return;
        }
        const brush = CanvasRenderingContext2D.prototype;
        brush.drawImage = new Proxy(Reflect.get(brush, "drawImage"), {
          apply(original, ctx, args) {
            if (args[0] === video)
              throw new DOMException("Decoder detached", "InvalidStateError");
            return Reflect.apply(original, ctx, args);
          },
        });
      }, fault);
      await page.keyboard.press("3");
      await expectStage(page, "duo");
      await expect(player).toHaveCSS("opacity", "0");
      await expectSoloFrame(page);
      duo();
      await expect(player).toHaveCSS("opacity", "1");
      await expect(page.locator("#backdrop .stage-still")).toHaveCount(0);
    } finally {
      duo();
    }
  });
}

test("ソロの初コマより早い切替は同じ下絵でつなぎ、終了時に破棄", async ({
  page,
}) => {
  const drum = await blockLoop(page, "drum");
  const duo = await blockLoop(page, "duo");
  try {
    await entry(page, "drum");
    await expectStage(page, "drum");
    await stops(page);
    await expectStage(page, "duo");
    const still = page.locator("#backdrop img.stage-still");
    await expect(still).toHaveAttribute("src", /stage-drum\.webp$/);
    await expect(still).toBeVisible();
    for (let i = 0; i < 3; i++) {
      await forceNext(page, "bell");
      await page.click("#lowerPanel");
      await expect(still).toBeVisible();
      await stops(page);
    }
    await page.click("#lowerPanel");
    await expect(page.locator("#bonusResult")).toBeVisible();
    await expect(
      page.locator("#backdrop .stage-still, #backdrop video"),
    ).toHaveCount(0);
  } finally {
    drum();
    duo();
  }
});

test("プロローグのカラオケがゆっくり動き、12秒ごとにフェードで切り替わる", async ({
  page,
}, info) => {
  const s = initial();
  expect(start(s, "at", () => 0.98)).toBe(true);
  for (const i of [0, 1, 2]) expect(stop(s, i)).toBe(true);
  expect(start(s, "miss", () => 0.98)).toBe(true);
  for (const i of [0, 1, 2]) expect(stop(s, i)).toBe(true);
  expect(start(s, "miss", () => 0.98)).toBe(true);
  const seed = await addSaveInitScript(
    page,
    (data) => {
      window.testSave.setItem(
        "melslot.v3",
        JSON.stringify({ s: data, levels: {}, sound: false }),
      );
    },
    s,
  );
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 320, height: 568 });
  const now = Date.now();
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60_000);
  await page.goto("/");
  await seed.dispose();
  const shots = page.locator("#backdrop .prologue-scene");
  const art = shots.last();
  const lcd = page.locator(".lcd");
  await expect(art).toHaveAttribute("data-cut", "sing");
  await expect(art).toHaveCSS("animation-name", "karaoke-pan, none");
  await expect(art).toHaveCSS("animation-duration", "12s, 0.7s");
  await expect(page.locator("#backdrop video")).toHaveCount(0);
  await page.evaluate(async () => {
    await Promise.all(
      ["tambourine", "ice-cream"].map((cut) => {
        const image = new Image();
        image.src = "./assets/prologue-" + cut + ".jpg";
        return image.decode();
      }),
    );
  });
  await page.clock.runFor(11_999);
  await expect(art).toHaveAttribute("data-cut", "sing");
  await page.click("#menu");
  await expect(art).toHaveCSS("animation-play-state", "paused");
  await page.clock.runFor(5000);
  await expect(art).toHaveAttribute("data-cut", "sing");
  // The close event resumes the cut timer after the button's click.
  const closeMenu = () =>
    page.locator("#ok").evaluate(
      (button: HTMLButtonElement) =>
        new Promise<void>((done) => {
          button.closest("dialog")!.addEventListener("close", () => done(), {
            once: true,
          });
          button.click();
        }),
    );
  await closeMenu();
  for (const [cut, time] of [
    ["tambourine", 1],
    ["ice-cream", 12_000],
    ["sing", 12_000],
  ] as const) {
    await page.clock.runFor(time);
    await expect(art).toHaveAttribute("data-cut", cut);
    await expect(shots).toHaveCount(2);
    await expect(art).toHaveCSS("animation-name", "karaoke-pan, st-arrive");
    await expect(art).toHaveCSS("animation-play-state", "running");
    const opacity = await art.evaluate((image) => {
      const fade = image
        .getAnimations()
        .find(
          (animation) =>
            animation instanceof CSSAnimation &&
            animation.animationName === "st-arrive",
        )!;
      fade.pause();
      fade.currentTime = 350;
      const halfway = Number(getComputedStyle(image).opacity);
      fade.finish();
      return halfway;
    });
    expect(opacity).toBeCloseTo(0.5);
    await expect(shots).toHaveCount(1);
    await lcd.screenshot({ path: info.outputPath(cut + ".png") });
  }
});

test("連続で当選したプロローグもBONUS STARTから1枚目を12秒表示する", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await pauseAwardClock(page);
  await page.goto("/");

  const lower = page.locator("#lowerPanel");
  const art = page.locator("#backdrop .prologue-scene").last();
  const stopAll = async () => {
    for (const key of "123") await page.keyboard.press(key);
  };
  const startPrologue = async () => {
    await forceDetails(page, "at", { phase: "opening", left: "100" });
    await pullLever(page);
    await expect(page.locator(".spinning")).toHaveCount(3);
    await stopAll();
    if ((await lower.getAttribute("data-action")) === "bet")
      await lower.click();
    await acceptAward(page, "paused");
    await stopAll();
    await forceNext(page, "miss");
    await pullLever(page);
    await expect(page.locator("#bonusStart")).toHaveAttribute(
      "data-title",
      "prologueStart",
    );
  };

  await startPrologue();
  await expect(art).toHaveAttribute("data-cut", "sing");
  await page.evaluate(async () => {
    await Promise.all(
      ["tambourine", "ice-cream"].map((cut) => {
        const image = new Image();
        image.src = "./assets/prologue-" + cut + ".jpg";
        return image.decode();
      }),
    );
  });
  await page.clock.runFor(18_000);
  await expect(art).toHaveAttribute("data-cut", "tambourine");
  await stopAll();

  await startPrologue();
  await expect(art).toHaveAttribute("data-cut", "sing");
  await page.clock.runFor(11_999);
  await expect(art).toHaveAttribute("data-cut", "sing");
  await page.clock.runFor(1);
  await expect(art).toHaveAttribute("data-cut", "tambourine");
  await page.clock.runFor(12_000);
  await expect(art).toHaveAttribute("data-cut", "ice-cream");
});
