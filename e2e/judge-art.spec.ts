import { pathToFileURL } from "node:url";
import type { Page } from "@playwright/test";
import { initial, start, stop } from "../src/engine/game.ts";
import { lightSpan, judgeLanding } from "./reveal-times.ts";
import { test, expect } from "./fixtures.ts";

const artwork = "#judgeView > .judge-art";
const panel = "#lowerPanel";
const production = "http://127.0.0.1:4374/";
const files = ["judge-blue.jpg", "judge-double.jpg", "judge-single.jpg"];

async function prepare(page: Page, roll: number, off = false) {
  const s = initial();
  if (off) s.moviesMode = "off";
  for (const flag of ["judge", "miss", "miss"] as const) {
    expect(start(s, flag, () => 0.98)).toBe(true);
    for (const reel of [0, 1, 2]) expect(stop(s, reel)).toBe(true);
  }
  expect(s.judge?.step).toBe("ready");
  s.points = 1000;
  await page.addInitScript(
    (seed) => {
      if (!localStorage.getItem("melslot.v2"))
        localStorage.setItem(
          "melslot.v2",
          JSON.stringify({ s: seed.s, sound: false }),
        );
      Math.random = () => seed.roll;
    },
    { s, roll },
  );
}

// Measured lower lip positions in the uncropped, text-free originals.
for (const [kind, name, roll, lip, label] of [
  ["bonus", "single", 0.98, 0.634, "BIG BONUS"],
  ["double", "double", 0.3, 0.54, "W BONUS"],
  ["blue", "blue", 0.01, 0.594, "BLUE BONUS"],
] as const) {
  test(
    name + "の7着地と復元で顔・獲得枚数・満タン時のMAXが重ならない",
    async ({ page }) => {
      const now = Date.UTC(2026, 1, 1);
      await page.clock.install({ time: now });
      await page.clock.pauseAt(now + 60000);
      await page.emulateMedia({ reducedMotion: "no-preference" });
      const loaded = new Set<string>();
      page.on("request", (req) => {
        const file = new URL(req.url()).pathname.split("/").pop();
        if (file && files.includes(file)) loaded.add(file);
      });
      await prepare(page, roll);
      await page.goto("/");
      await expect.poll(() => [...loaded].sort()).toEqual(files);
      const art = page.locator(artwork);
      await expect(art).toHaveCount(0);
      await page.click(panel);
      await page.clock.runFor(judgeLanding[kind] - 1);
      await expect(page.locator("#judgeView")).toHaveAttribute(
        "data-step",
        "align",
      );
      await expect(art).toHaveCount(0);
      const caption = page.locator(".judge-cue");
      await expect(caption).toHaveText("揃うのは…！？");
      await page.clock.runFor(1);
      await expect(art).toHaveAttribute(
        "src",
        "./assets/judge-" + name + ".jpg",
      );
      await expect(page.locator(".judge-title")).toHaveText(label);
      await expect(page.locator(".judge-sevens img")).toHaveCount(
        kind === "double" ? 2 : 1,
      );
      await expect(page.locator("#points.full > b")).toHaveText("MAX");
      const fixed =
        kind === "bonus" ? "100枚" : kind === "double" ? "200枚" : "";
      await expect(caption).toHaveText(fixed);
      await page.clock.runFor(lightSpan);
      await page.evaluate(() => document.fonts.ready.then(() => true));
      for (const width of [320, 390, 1440]) {
        await page.setViewportSize({
          width,
          height: width === 320 ? 568 : 900,
        });
        const bounds = await page.locator("#judgeView").evaluate((view) => {
          const box = (selector: string) =>
            document.querySelector(selector)!.getBoundingClientRect();
          const photo = box(".judge-art");
          const screen = view.getBoundingClientRect();
          const band = box(".judge-score");
          const cue = box(".judge-cue");
          const meter = box("#points b");
          return {
            clear: (band.top - photo.top) / photo.height,
            hasValue: cue.width > 0 && cue.height > 0,
            fits: [".judge-sevens", ".judge-title", ".judge-cue"].every(
              (sel) => {
                const rect = box(sel);
                if (sel === ".judge-cue" && !rect.height) return true;
                return (
                  rect.left >= screen.left &&
                  rect.right <= screen.right &&
                  rect.bottom <= screen.bottom
                );
              },
            ),
            separate:
              band.bottom < box("#points").top &&
              (!cue.height ||
                (cue.right < meter.left &&
                  cue.bottom < box("#points").top &&
                  cue.top >= band.bottom)),
          };
        });
        expect(bounds.clear).toBeGreaterThan(lip);
        expect(bounds.hasValue).toBe(!!fixed);
        expect(bounds.fits).toBe(true);
        expect(bounds.separate).toBe(true);
      }
      await page.reload();
      await expect(art).toHaveAttribute(
        "src",
        "./assets/judge-" + name + ".jpg",
      );
      await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
      await expect(page.locator(".judge-title")).toHaveText(label);
      await expect(page.locator("#points")).toHaveText("MAX");
      await expect(caption).toHaveText(fixed);
      await expect(caption).toBeVisible({ visible: !!fixed });
      await page.click(panel);
      await expect(art).toHaveCount(0);
    },
  );
}

test("本番は視差軽減中も青7の確定画を表示し、帯と絵を動かさない", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await prepare(page, 0.01);
  await page.goto(production);
  await page.click(panel);
  await expect(page.locator(artwork)).toHaveAttribute(
    "src",
    "./assets/judge-blue.jpg",
  );
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
  expect(
    await page
      .locator(artwork + ",.judge-score")
      .evaluateAll((nodes) => nodes.flatMap((n) => n.getAnimations()).length),
  ).toBe(0);
});

test("画像が欠けた場合も7と確定枚数は舞台上に残る", async ({ page }) => {
  await page.route("**/assets/judge-single.jpg", (route) => route.abort());
  await prepare(page, 0.98, true);
  await page.goto("/");
  await page.click(panel);
  await expect(page.locator(".judge-title")).toHaveText("BIG BONUS");
  await expect(page.locator(".judge-cue")).toHaveText("100枚");
  await expect(page.locator(".judge-sevens img")).toHaveCount(1);
  await expect(page.locator(artwork)).toHaveCount(0);
  await expect(page.locator(".judge-rig")).toBeVisible();
  await page.click(panel);
  await expect(page.locator(".spinning")).toHaveCount(3);
});

test("遅れて届いた絵が次のゲームを上書きしない", async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/assets/judge-single.jpg", async (route) => {
    await gate;
    await route.continue();
  });
  await prepare(page, 0.98, true);
  const done = page.waitForEvent("requestfinished", (r) =>
    r.url().endsWith("judge-single.jpg"),
  );
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.click(panel);
  await expect(page.locator(".judge-title")).toHaveText("BIG BONUS");
  await expect(page.locator(artwork)).toHaveCount(0);
  await page.click(panel);
  release();
  await done;
  await page.waitForLoadState("load");
  await expect(page.locator("#judgeView")).toBeHidden();
  await expect(page.locator(artwork)).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(3);
});

test("オフラインの単体HTMLにも文字のない3枚の確定画を同梱する", async ({
  page,
  context,
}) => {
  await context.setOffline(true);
  await page.goto(pathToFileURL("standalone/melslot.html").href);
  expect(
    await page.evaluate(async (names) => {
      return Promise.all(
        names.map(async (name) => {
          const image = new Image();
          image.src = globalThis.melslotFiles!["assets/" + name];
          await image.decode();
          return (
            image.src.startsWith("blob:") &&
            image.naturalWidth * 9 === image.naturalHeight * 16
          );
        }),
      );
    }, files),
  ).toEqual([true, true, true]);
});
