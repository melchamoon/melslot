import type { Page } from "@playwright/test";
import { applyPracticeDetails } from "../src/debug/practice.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import type { GameState, HoldStory } from "../src/engine/types.ts";
import { forceDetails } from "./debug.ts";
import { test, expect } from "./fixtures.ts";
import { expectedGain, observeTakes, readyTakes, playLog } from "./takes.ts";

const lever = (page: Page) => page.keyboard.press("Space");
async function marks(page: Page, expected: number) {
  const found = (await playLog(page)).filter(
    (t) => t.key === "hotCut" || t.key === "impact",
  );
  expect(found.map((t) => t.key)).toEqual(
    Array.from({ length: expected }, () => "hotCut"),
  );
  for (const hit of found) {
    expect(hit.gain).toBeCloseTo(expectedGain("hotCut"), 5);
    expect(hit.offset).toBe(0);
  }
  return found;
}

async function open(page: Page, s: GameState) {
  const epoch = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: epoch });
  await page.clock.pauseAt(epoch + 60000);
  await observeTakes(page);
  await page.addInitScript((state) => {
    Math.random = () => 0.98;
    if (!localStorage.getItem("melslot.v1"))
      localStorage.setItem(
        "melslot.v1",
        JSON.stringify({ s: state, sound: true, levels: {} }),
      );
    const decode: typeof HTMLImageElement.prototype.decode =
      Object.getOwnPropertyDescriptor(
        HTMLImageElement.prototype,
        "decode",
      )!.value;
    const loaded = new Set<string>();
    HTMLImageElement.prototype.decode = async function () {
      await decode.call(this);
      if (
        /[/]assets[/](?:rehearsal|cut-(?:duo|drum|string))[.]jpg$/.test(
          this.src,
        )
      ) {
        loaded.add(this.src);
        document.documentElement.dataset.shotsReady = String(loaded.size);
      }
    };
  }, s);
  await page.goto("/");
  await readyTakes(page);
  await page.addStyleTag({
    content:
      ".practice-take,.practice-take *, .st-moment { animation-play-state:paused!important }",
  });
  await marks(page, 0);
}
// Restore the spoken reply while an earlier stop's park picture is still
// being decoded. Keep the real image and release it after the second stop.
async function holdParkPhoto(page: Page) {
  await page.addInitScript(() => {
    const prototype = HTMLImageElement.prototype;
    prototype.decode = new Proxy(Reflect.get(prototype, "decode"), {
      async apply(fn, photo: HTMLImageElement, args: []) {
        await Reflect.apply(fn, photo, args);
        if (!photo.src.endsWith("/assets/cue-park.jpg")) return;
        document.documentElement.dataset.parkPending = "";
        await new Promise<void>((resolve) =>
          window.addEventListener("show-park", () => resolve(), { once: true }),
        );
      },
    });
  });
}
async function restore(page: Page) {
  await page.reload();
  await readyTakes(page);
  await marks(page, 0);
}

async function exchange(page: Page, story: HoldStory, turn: 3 | 4) {
  await open(page, {
    ...initial(),
    mode: "rush",
    phase: "main",
    at: 1,
    games: 85,
    left: 12,
    track: "drum",
    hold: {
      total: 5,
      left: turn === 4 ? 2 : 3,
      part: -1,
      story,
      pending: true,
      prize: "",
      peak: 4,
    },
  });
  await expect(page.locator("html")).toHaveAttribute("data-shots-ready", "3");
  await lever(page);
  await expect(page.locator(".lcd")).toHaveAttribute(
    "data-st-level",
    String(turn),
  );
  await marks(page, 0);
}
for (const [story, first] of [
  ["count", 2],
  ["answer", 1],
  ["unison", 1],
] as const) {
  test(
    story + "の赤枠は最初の写真の瞬間だけ。切り返しと第3停止で重ねない",
    async ({ page }) => {
      await exchange(page, story, 4);
      for (const [index, key] of ["2", "1", "3"].entries()) {
        await page.keyboard.press(key);
        const shots = page.locator(".st-moment .st-glance");
        if (index + 1 <= first)
          await expect(shots).toHaveCount(index + 1 === first ? 1 : 0);
        if (story === "unison") await expect(shots).toHaveCount(1);
        await marks(page, index + 1 < first ? 0 : 1);
      }
      await expect(page.locator("#stStory")).toHaveAttribute("data-step", "4");
      await lever(page);
      await expect(page.locator("#stStory")).toHaveAttribute(
        "data-step",
        "final",
      );
      await marks(page, 1);
    },
  );
}
test("赤の1枚目を見た後の続きから遊んでも、返答のたびに音を再発しない", async ({
  page,
}) => {
  await exchange(page, "unison", 4);
  await page.keyboard.press("2");
  await marks(page, 1);
  await restore(page);
  await expect(page.locator("html")).toHaveAttribute("data-shots-ready", "3");
  for (const key of "31") {
    await page.keyboard.press(key);
    await expect(page.locator(".st-moment .st-glance")).toHaveCount(1);
    await marks(page, 0);
  }
});

test("緑の掛け合いは演奏写真が3枚出ても専用音を加えない", async ({ page }) => {
  await exchange(page, "unison", 3);
  for (const key of "132") {
    await page.keyboard.press(key);
    await expect(page.locator(".st-moment .st-glance")).toHaveCount(1);
    await marks(page, 0);
  }
});

for (const tone of ["red", "special"] as const) {
  test(
    "公園の" + tone + "は二人の写真を出した時だけ。赤文字や復元には足さない",
    async ({ page }) => {
      await open(page, { ...initial(), games: 1200, since: 22 });
      await forceDetails(page, "park", {
        gate: "101",
        left: "1",
        destination: "normal",
        tone,
      });
      await lever(page);
      await marks(page, 0);
      const photo = page.locator("#cueShot[data-kind=park]");
      await page.keyboard.press("2");
      if (tone === "special") {
        await expect(photo).toHaveAttribute("data-beat", "count");
        await marks(page, 1);
        await holdParkPhoto(page);
        await restore(page);
        await expect(page.locator("html")).toHaveAttribute(
          "data-park-pending",
          "",
        );
        await expect(photo).toHaveCount(0);
      } else {
        await expect(photo).toHaveCount(0);
        await expect(page.locator(".lyric")).toBeVisible();
      }
      await page.keyboard.press("3");
      if (tone === "special") {
        await page.evaluate(() => window.dispatchEvent(new Event("show-park")));
        await expect(photo).toHaveAttribute("data-beat", "reply");
        await expect(photo).toHaveAttribute("data-answer", "");
        await expect(photo).not.toHaveAttribute("data-arrive", "");
        await marks(page, 0);
      }
      await page.keyboard.press("1");
      await marks(page, 0);
    },
  );
}

for (const color of ["blue", "red"] as const) {
  test(
    "セッションの" +
      color +
      "。赤のソロと応答は各1回。最終のFREEZEには足さない",
    async ({ page }) => {
      await open(page, initial());
      await forceDetails(page, "cz", {
        result: "now",
        game: "4",
        lock: "3",
        actor: "M",
        color,
      });
      await lever(page);
      const lock = page.locator("#lock[data-take]");
      for (const [position, shot] of ["solo", "reply", "together"].entries()) {
        await expect(lock).toHaveAttribute("data-shot", shot);
        await expect(lock).toHaveAttribute(
          "data-lock-color",
          position === 2 ? "red" : color,
        );
        const n = color === "red" ? Math.min(2, position + 1) : 0;
        await marks(page, n);
        if (position === 1 && color === "red") {
          await restore(page);
          await expect(page.locator("#lock[data-take]")).toHaveCount(0);
        }
        await page.keyboard.press(String(position + 1));
        if (position === 1 && color === "red") {
          await expect(lock).toHaveAttribute("data-shot", "together");
          await marks(page, 0);
          await page.keyboard.press("3");
          break;
        }
      }
      await marks(page, 0);
    },
  );
}

async function practice(page: Page, game: number) {
  const s = initial();
  expect(start(s, "practice8", () => 0.98)).toBe(true);
  expect(
    applyPracticeDetails(s, "practice8", {
      game,
      hint: 3,
      songGame: 0,
      prize: "",
      track: "duo",
      marks: [],
      previous: [3, 1, 0, 0, 0, 0, 0, 0],
      route: "skip",
    }),
  ).toBe(true);
  for (const key of [0, 1, 2]) expect(stop(s, key)).toBe(true);
  expect(start(s, "miss", () => 0.98)).toBe(true);
  await open(page, s);
  await expect(page.locator("html")).toHaveAttribute("data-shots-ready", "1");
  for (const key of "312") await page.keyboard.press(key);
  const face = page.locator(".practice-reaction");
  await expect(face).toHaveAttribute("data-cue", game < 8 ? "first" : "repeat");
  await marks(page, 0);
  expect(
    (await playLog(page)).filter((t) => t.key === "excellent"),
  ).toHaveLength(1);
}
for (const game of [5, 12]) {
  test(
    "練習" + game + "G。赤点灯時は従来音、手元から顔が見えた時に1度だけ鳴る",
    async ({ page }) => {
      await practice(page, game);
      await page.clock.runFor(252);
      await marks(page, 0);
      await page.clock.runFor(1);
      await marks(page, 1);
      await page.clock.runFor(2300);
      await marks(page, 1);
      await restore(page);
      await expect(page.locator(".practice-reaction")).toHaveCount(0);
    },
  );
}

test("練習の赤で顔を出す前に次レバーを引いたら、前の音は遅れて出ない", async ({
  page,
}) => {
  await practice(page, 5);
  await page.clock.runFor(170);
  await lever(page);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await page.clock.runFor(2200);
  await marks(page, 0);
});
