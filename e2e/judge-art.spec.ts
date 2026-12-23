import { addSaveInitScript } from "./save-script.ts";
import { pathToFileURL } from "node:url";
import type { Page } from "@playwright/test";
import { initial, start, stop } from "../src/engine/game.ts";
import { lightSpan, judgeLanding } from "./reveal-times.ts";
import { test, expect } from "./fixtures.ts";

const scene = "#judgeView > .judge-win";
const artwork = scene + " > .judge-art";
const pieces = scene + " > .judge-piece";
const panel = "#lowerPanel";
const pictures = ["judge-blue.jpg", "judge-double.jpg", "judge-single.jpg"];
const letters = [
  "molten-blue-7.webp",
  "molten-blue-bonus.webp",
  "molten-blue-sky.webp",
  "molten-gold-bonus.webp",
  "molten-gold-w.webp",
  "molten-red-7.webp",
  "molten-red-big.webp",
  "molten-red-bonus.webp",
];
const files = [...pictures, ...letters];

async function prepare(page: Page, roll: number) {
  const s = initial();
  for (const flag of ["judge", "miss", "miss"] as const) {
    expect(start(s, flag, () => 0.98)).toBe(true);
    for (const reel of [0, 1, 2]) expect(stop(s, reel)).toBe(true);
  }
  expect(s.judge?.step).toBe("ready");
  s.points = 1000;
  await addSaveInitScript(
    page,
    (seed) => {
      if (!localStorage.getItem("melslot.v3"))
        window.testSave.setItem(
          "melslot.v3",
          JSON.stringify({ s: seed.s, sound: false }),
        );
      Math.random = () => seed.roll;
    },
    { s, roll },
  );
}

// Each face from the brows to the lower lip in the text-free originals, as
// left, top, right and bottom. The title pieces are listed back to front.
for (const [kind, name, roll, label, faces, title] of [
  [
    "bonus",
    "single",
    0.98,
    "BIG BONUS",
    [[0.5, 0.35, 0.72, 0.634]],
    ["red-7", "red-big", "red-bonus"],
  ],
  [
    "double",
    "double",
    0.3,
    "W BONUS",
    [
      [0.24, 0.34, 0.365, 0.54],
      [0.65, 0.34, 0.77, 0.54],
    ],
    ["gold-w", "red-7", "red-7", "gold-bonus"],
  ],
  [
    "blue",
    "blue",
    0.01,
    "SKY BONUS",
    [
      [0.24, 0.41, 0.39, 0.594],
      [0.59, 0.3, 0.75, 0.51],
    ],
    ["blue-7", "blue-sky", "blue-bonus"],
  ],
] as const) {
  test(
    name + "の7着地と復元で立体文字が液晶に収まり、顔に重ならない",
    async ({ page }) => {
      const now = Date.UTC(2026, 1, 1);
      await page.clock.install({ time: now });
      await page.clock.pauseAt(now + 60000);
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
      await page.clock.runFor(1);
      await expect(art).toHaveAttribute(
        "src",
        "./assets/judge-" + name + ".jpg",
      );
      await expect(page.locator(".judge-title")).toHaveText(label);
      await expect(page.locator(".judge-sevens img")).toHaveCount(
        kind === "double" ? 2 : 1,
      );
      // The molten title covers the same words in the status.
      const shown = () =>
        page
          .locator(pieces)
          .evaluateAll((all) =>
            all.map((el) => [
              el.getAttribute("data-piece"),
              getComputedStyle(el).animationName,
            ]),
          );
      expect(await shown()).toEqual(
        title.map((piece) => [
          piece,
          kind === "double" && piece === "red-7" ? "judge-slide" : "judge-slam",
        ]),
      );
      await expect(page.locator(".judge-score")).toHaveCSS("opacity", "0");
      await expect(page.locator(".judge-flash")).toHaveCSS(
        "animation-name",
        "judge-landing-fade",
      );
      // LIVE JUDGE shows neither the medal count nor the live points.
      await expect(page.locator("#points")).toBeHidden();
      await page.clock.runFor(lightSpan);
      const still = title.map((piece) => [piece, "none"]);
      expect(await shown()).toEqual(still);
      for (const width of [320, 390, 1440]) {
        await page.setViewportSize({
          width,
          height: width === 320 ? 568 : 900,
        });
        const boxes = await page.locator(pieces).evaluateAll((all) => {
          const screen = all[0].parentElement!.getBoundingClientRect();
          return all.map((el) => {
            const box = el.getBoundingClientRect();
            return [
              (box.left - screen.left) / screen.width,
              (box.top - screen.top) / screen.height,
              (box.right - screen.left) / screen.width,
              (box.bottom - screen.top) / screen.height,
            ];
          });
        });
        expect(boxes).toHaveLength(title.length);
        for (const [left, top, right, bottom] of boxes) {
          expect(Math.min(left, top)).toBeGreaterThanOrEqual(0);
          expect(Math.max(right, bottom)).toBeLessThanOrEqual(1);
          for (const [x0, y0, x1, y1] of faces)
            expect(left > x1 || right < x0 || top > y1 || bottom < y0).toBe(
              true,
            );
        }
      }
      await page.reload();
      await expect(art).toHaveAttribute(
        "src",
        "./assets/judge-" + name + ".jpg",
      );
      await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
      expect(await shown()).toEqual(still);
      await expect(page.locator(".judge-flash")).toHaveCSS("opacity", "0");
      await expect(page.locator(".judge-title")).toHaveText(label);
      await expect(page.locator("#points")).toBeHidden();
      if (kind === "blue")
        await page.addStyleTag({
          content:
            "[data-leaving] { animation-play-state: paused !important; }",
        });
      await page.click(panel);
      const outgoing = page.locator(scene);
      if (kind === "blue") {
        // The picture and its title leave together.
        await expect(outgoing).toHaveAttribute("data-leaving", "");
        expect(await shown()).toEqual(still);
        await expect(page.locator(".sky-background")).toHaveCSS(
          "background-image",
          /sky-background-day\.webp/,
        );
        await expect(page.locator(".judge-score")).toHaveCSS(
          "animation-name",
          "sky-entry-score",
        );
        const opacity = await outgoing.evaluate((el) => {
          el.getAnimations()[0].currentTime = 210;
          return getComputedStyle(el).opacity;
        });
        expect(Number(opacity)).toBeCloseTo(0.5, 2);
        await outgoing.evaluate((el) => el.getAnimations()[0].finish());
      }
      await expect(outgoing).toHaveCount(0);
    },
  );
}

for (const [missing, art] of [
  ["judge-single.jpg", 0],
  ["molten-red-big.webp", 1],
] as const)
  test(missing + "が欠けた場合も7と種類は文字で残る", async ({ page }) => {
    await page.route("**/assets/" + missing, (route) => route.abort());
    await prepare(page, 0.98);
    await page.goto("/");
    await page.click(panel);
    await expect(page.locator(".judge-title")).toHaveText("BIG BONUS");
    await expect(page.locator(".judge-sevens img")).toHaveCount(1);
    await expect(page.locator(".judge-score")).toHaveCSS("opacity", "1");
    await expect(page.locator(artwork)).toHaveCount(art);
    await expect(page.locator(pieces)).toHaveCount(0);
    await expect(page.locator(".judge-rig")).toBeVisible({ visible: !art });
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
  await prepare(page, 0.98);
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

test("オフラインの単体HTMLにも3枚の確定画と立体文字を同梱する", async ({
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
            (name.startsWith("molten-") ||
              image.naturalWidth * 9 === image.naturalHeight * 16)
          );
        }),
      );
    }, files),
  ).toEqual(files.map(() => true));
});
