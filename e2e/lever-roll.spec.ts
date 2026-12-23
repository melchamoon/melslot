import { addSaveInitScript } from "./save-script.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import { beforeSettlement, holdScene } from "../src/scene-view.ts";
import { enterBonus } from "./bonus-entry.ts";
import { expect, test } from "./fixtures.ts";

function play(s: GameState, flag: Flag) {
  expect(start(s, flag, () => 0.97)).toBe(true);
  const before = beforeSettlement(s);
  for (const reel of s.spin!.nav ?? [0, 1, 2]) expect(stop(s, reel)).toBe(true);
  holdScene(s, before);
}

const clips = [
  ["bonus", "encore", 2],
  ["songDrum", "drum", 0],
  ["songGuitar", "guitar", 1],
  ["songDuo", "duo", 2],
] as const;

for (const [flag, clip, index] of clips) {
  test(`${clip}は${clip === "encore" ? "開演の見出しの後" : "課題曲紹介と同じフレーム"}に回転し、第1停止を受ける`, async ({
    page,
  }) => {
    const s = initial();
    if (flag === "bonus") enterBonus(s, flag);
    else play(s, flag);
    if (flag === "bonus") {
      s.phase = "st";
      s.left = 1;
      s.resume = 10;
      play(s, "bell");
      expect(s.bonusResult?.games).toBe(1);
      expect(s.mode).toBe("rush");
      expect(s.phase).toBe("st");
    }
    expect(s.lastClip).toBe(clip);
    await addSaveInitScript(
      page,
      (saved) => {
        if (!localStorage.getItem("melslot.v3"))
          window.testSave.setItem(
            "melslot.v3",
            JSON.stringify({ s: saved, sound: false, levels: {} }),
          );
      },
      s,
    );
    let unblock!: () => void;
    const pending = new Promise<void>((resolve) => {
      unblock = resolve;
    });
    if (clip !== "encore")
      await page.route(
        "**/assets/challenge-" + clip + ".jpg",
        async (route) => {
          await pending;
          await route.continue();
        },
      );
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const film = page.locator(".lcd > video");
    if (flag === "bonus") {
      await page.keyboard.press("b");
      await expect(page.locator("#bonusResult")).toBeVisible();
    }
    try {
      const observed = await page.evaluate(() => {
        const lever = document.querySelector<HTMLButtonElement>("#lever")!;
        lever.click();
        const spinning = document.querySelectorAll(".reel.spinning .strip");
        return {
          moving: [...spinning].map((el) => getComputedStyle(el).animationName),
          enabled: document.querySelectorAll(".stops button:enabled").length,
          action: lever.dataset.action,
          waiting: !!document.querySelector(
            ".lcd > video[data-waiting-frame]:not([hidden])",
          ),
          song: document.querySelector<HTMLElement>(".lcd > .challenge-intro")
            ?.dataset.track,
          result: !!document.querySelector("#bonusResult:not([hidden])"),
        };
      });
      // An entry to a set turns the reels only after its title.
      const held = flag === "bonus";
      expect(observed).toEqual({
        moving: held ? [] : ["spin", "spin", "spin"],
        enabled: held ? 0 : 3,
        action: "stop",
        waiting: false,
        song: held ? undefined : clip,
        result: false,
      });
      await expect(film).toBeHidden();
      if (held) {
        // The return to a set shows only its title, never a film.
        await expect(page.locator("#encoreStart")).toHaveAttribute(
          "data-title",
          "encore",
        );
        await expect(page.locator(".reel.spinning")).toHaveCount(3);
        await expect(film).toBeHidden();
      }
      if (flag === "bonus") await page.locator(".reel").nth(index).click();
      else if (index === 0) await page.click("#lowerPanel");
      else if (index === 1)
        await page.locator(".stops button").nth(index).click();
      else await page.keyboard.press(String(index + 1));
      await expect(film).toBeHidden();
      await expect(page.locator(".lcd > .challenge-intro")).toHaveCount(0);
      await expect(page.locator(".scene-cut")).toHaveCount(0);
      await expect(page.locator(".reel.spinning")).toHaveCount(2);
      const saved: GameState = await page.evaluate(
        () => JSON.parse(window.testSave.getItem("melslot.v3")!).s,
      );
      expect(saved.spin?.stopped).toEqual([index]);
      expect(saved.games).toBe(s.games);
      expect(saved.coins).toBe(s.coins - 3);
    } finally {
      unblock();
    }
    await page.reload();
    await expect(film).toBeHidden();
    await expect(page.locator(".reel.spinning")).toHaveCount(2);
    await page.keyboard.press("Space");
    await page.keyboard.press("Space");
    await expect(page.locator("#games")).toHaveText(String(s.games + 1));
  });
}
