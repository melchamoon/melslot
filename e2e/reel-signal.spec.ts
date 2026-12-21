import { addSaveInitScript } from "./save-script.ts";
import {
  flowerLanding,
  bonusLanding,
  lightSpan,
  releaseSpan,
} from "./reveal-times.ts";
import type { Page } from "@playwright/test";
import { initial, start, stop } from "../src/engine/game.ts";
import { test, expect } from "./fixtures.ts";
import { display, checkPulse } from "./reel-pulse.ts";
import { visibility } from "./visibility.ts";

async function prepare(page: Page, flag: "hold" | "cz" | "judge" | "chance") {
  const now = Date.UTC(2026, 1, 1);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const s = initial();
  start(s, flag, () => 0.92);
  for (const i of [0, 1, 2]) stop(s, i);
  await addSaveInitScript(
    page,
    (state) => {
      window.testSave.setItem(
        "melslot.v3",
        JSON.stringify({ s: state, sound: false, levels: {} }),
      );
      Math.random = () => 0.94;
    },
    s,
  );
  await page.goto("/");
}

const dark = { white: false, lamps: 0 };
for (const [flag, tone, end] of [
  ["hold", "silver", flowerLanding],
  ["cz", "cyan", flowerLanding],
  ["judge", "rainbow", bonusLanding],
] as const) {
  test(
    tone +
      "の逆回転着地ではセッション柄だけが左から12Hzで光り、赤7は点滅しない",
    async ({ page }) => {
      await prepare(page, flag);
      const frame = page.locator(".frame");
      expect(await page.evaluate(display)).toMatchObject(dark);
      await page.click("#lowerPanel");
      await page.clock.fastForward(end - 1);
      await expect(frame).toHaveAttribute("data-reveal", "align");
      expect(await page.evaluate(display)).toMatchObject(dark);
      await page.clock.fastForward(1);
      await expect(frame).toHaveAttribute("data-reveal", "session");
      await expect(frame).toHaveAttribute("data-glow", tone);
      expect(await page.evaluate(display)).toMatchObject({
        white: false,
        lamps: 3,
      });
      if (flag === "judge") {
        await visibility(page, true);
        await page.clock.fastForward(5000);
        expect(await page.evaluate(display)).toMatchObject({
          paused: 3,
        });
        await visibility(page, false);
        expect(await page.evaluate(display)).toMatchObject({ paused: 0 });
      }
      await checkPulse(page, "7", [1, 5, 9]);
      const artwork = page.locator(
        '.cell.hit-lit[data-symbol="7"] > img[alt="セッション柄"]',
      );
      await expect(artwork).toHaveCount(3);
      for (const img of await artwork.all()) {
        await expect(img).toHaveAttribute("src", /reels\/bloom[.]png$/);
        await expect(img).toHaveJSProperty("naturalWidth", 512);
      }
      await page.clock.runFor(lightSpan - 1);
      await expect(page.locator(".light-guide")).toHaveCount(0);
      await expect(frame).toHaveAttribute("data-reveal", "session");
      await expect(page.locator(".stops button:disabled")).toHaveCount(3);
      await page.clock.runFor(1);
      await expect(frame).toHaveAttribute("data-reveal", "release");
      expect(await page.evaluate(display)).toMatchObject(dark);
      await page.clock.fastForward(releaseSpan);
      await expect(page.locator(".reel.spinning")).toHaveCount(3);
      expect(await page.evaluate(display)).toMatchObject(dark);
    },
  );
}

test("通常の弱セッション目は払い出しの点灯だけを保つ", async ({ page }) => {
  await prepare(page, "chance");
  await expect(page.locator('.cell.hit-lit[data-symbol="7"]')).toHaveCount(1);
  expect(await page.evaluate(display)).toMatchObject(dark);
  await page.click("#lowerPanel");
  await expect(page.locator(".reel.spinning")).toHaveCount(3);
  expect(await page.evaluate(display)).toMatchObject(dark);
});
