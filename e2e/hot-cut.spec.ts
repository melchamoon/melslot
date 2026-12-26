import { afterSkillIntro } from "./save.ts";
import { addSaveInitScript } from "./save-script.ts";
import type { Page } from "@playwright/test";
import { applyPracticeDetails } from "../src/debug/practice.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import { forceDetails } from "./debug.ts";
import { test, expect } from "./fixtures.ts";
import { expectedGain, observeTakes, readyTakes, playLog } from "./takes.ts";

const lever = (page: Page) => page.keyboard.press("Space");
async function marks(
  page: Page,
  expected: number,
  cue: "hotCut" | "melon" = "hotCut",
) {
  const found = (await playLog(page)).filter(
    (t) => t.key === "hotCut" || t.key === "normalCut" || t.key === cue,
  );
  expect(found.map((t) => t.key)).toEqual(
    Array.from({ length: expected }, () => cue),
  );
  for (const hit of found) {
    expect(hit.gain).toBeCloseTo(expectedGain(cue), 5);
    if (cue === "hotCut") expect(hit.offset).toBe(0);
  }
  return found;
}

async function open(page: Page, s: GameState) {
  const epoch = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: epoch });
  await page.clock.pauseAt(epoch + 60000);
  await observeTakes(page);
  await addSaveInitScript(
    page,
    (state) => {
      Math.random = () => 0.98;
      if (!localStorage.getItem("melslot.v3"))
        window.testSave.setItem(
          "melslot.v3",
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
    },
    s,
  );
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

for (const tone of ["red", "special"] as const) {
  test("公園の" + tone + "では挿絵の効果音を足さない", async ({ page }) => {
    await open(page, {
      ...initial(),
      skills: afterSkillIntro(),
      games: 1200,
      since: 22,
    });
    await forceDetails(page, "park", {
      gate: "101",
      left: "1",
      destination: "normal",
      tone,
    });
    await lever(page);
    await marks(page, 0, "melon");
    const photo = page.locator("#cueShot[data-kind=park]");
    await page.keyboard.press("2");
    if (tone === "special") {
      await expect(photo).toHaveAttribute("data-beat", "count");
      await marks(page, 0, "melon");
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
    await marks(page, 0, "melon");
    await page.keyboard.press("3");
    if (tone === "special") {
      await page.evaluate(() => window.dispatchEvent(new Event("show-park")));
      await expect(photo).toHaveAttribute("data-beat", "reply");
      await expect(photo).not.toHaveAttribute("data-arrive", "");
      await marks(page, 0, "melon");
    }
    await page.keyboard.press("1");
    await marks(page, 0, "melon");
  });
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
    (await playLog(page)).filter((t) => t.key === "practiceRed"),
  ).toHaveLength(1);
}
for (const game of [5, 12]) {
  test(
    "練習" +
      game +
      "G。赤点灯の音だけが鳴り、手元から顔が見えた時に別の音を足さない",
    async ({ page }) => {
      await practice(page, game);
      await page.clock.runFor(2553);
      await marks(page, 0);
      expect(
        (await playLog(page)).filter((t) => t.key === "practiceRed"),
      ).toHaveLength(1);
      await restore(page);
      await expect(page.locator(".practice-reaction")).toHaveCount(0);
    },
  );
}
