import type { Page } from "@playwright/test";
import { initial, start, stop } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import { payingBonus } from "./bonus-entry.ts";
import { forceDetails, forceNext } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { seedSave } from "./save.ts";

const lyric = ".lcd > .lyric";
const lever = (page: Page) => page.keyboard.press("Space");
async function stops(page: Page, order = "123") {
  for (const key of order) await page.keyboard.press(key);
}
async function open(page: Page, s: GameState = initial()) {
  await seedSave(page, { s, sound: false }, 0.98);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
}
async function red(page: Page) {
  await expect(page.locator("#bonusOrder")).toBeHidden();
  await expect(page.locator(lyric)).toHaveText(/\S/);
  await expect(page.locator(lyric)).toHaveClass(/emphasis/);
}

test("楽曲中のレア小役は、曲の掛け合いを赤くしてナビを出さない", async ({
  page,
}) => {
  await open(page);
  await forceDetails(page, "songDrum", { songGame: "1" });
  await lever(page);
  await stops(page);
  await forceNext(page, "cherry");
  await lever(page);
  await red(page);
  await stops(page, "2");
  await page.reload();
  await red(page);
  await stops(page, "13");
  await forceNext(page, "miss");
  await lever(page);
  await expect(page.locator(lyric)).toHaveText(/\S/);
  await expect(page.locator(lyric)).not.toHaveClass(/emphasis/);
});

test("誘いの2G目のレア小役は、会話の続きを赤くして停止・BET・再読込でも保つ", async ({
  page,
}) => {
  await open(page, { ...initial(), games: 9, since: 9 });
  await forceNext(page, "cherry");
  await lever(page);
  await expect(page.locator(lyric)).not.toHaveClass(/emphasis/);
  await stops(page);
  await forceNext(page, "melon");
  await lever(page);
  await red(page);
  await stops(page);
  await red(page);
  await page.keyboard.press("b");
  await page.reload();
  await red(page);
});

test("ポイントが満タンのボーナスでは、レア小役の掛け合いがナビの代わりに出る", async ({
  page,
}) => {
  const s = initial();
  payingBonus(s, "double");
  // The first game that pays has its own title.
  start(s, "miss", () => 0.98);
  for (const reel of [0, 1, 2]) stop(s, reel);
  s.points = 1000;
  await open(page, s);
  await forceNext(page, "chance");
  await lever(page);
  await expect(page.locator("#bonusOrder")).toBeHidden();
  await expect(page.locator(lyric)).toHaveText(/\S/);
  const call = await page.locator(lyric).innerText();
  await stops(page, "12");
  await expect(page.locator(lyric)).not.toHaveText(call);
  await expect(page.locator(lyric)).toHaveText(/\S/);
});

for (const kind of ["bonus", "double", "blue"] as const)
  test(
    kind + " の消化1G目のレア小役は、開始の見出しの下にナビを出す",
    async ({ page }, info) => {
      await open(page, payingBonus(initial(), kind));
      await forceNext(page, "chance");
      await lever(page);
      const card = page.locator("#bonusStart");
      const nav = page.locator("#bonusOrder[data-rare]");
      await expect(card).toHaveAttribute("data-title", /Row$/);
      await expect(nav).toBeVisible();
      await expect(page.locator(lyric)).toHaveText("");
      // The total of SKY BONUS leaves before the plates settle.
      await expect(async () => {
        const [plates, title] = await Promise.all([
          nav.boundingBox(),
          card.locator("strong").boundingBox(),
        ]);
        expect(title!.y + title!.height).toBeLessThanOrEqual(plates!.y + 1);
      }).toPass({ timeout: 2000 });
      await page
        .locator(".lcd")
        .screenshot({ path: info.outputPath("start-" + kind + ".png") });
      await stops(page, "1");
      await page.reload();
      await expect(nav.locator('> span[data-nav="!"]')).toHaveCount(2);
    },
  );

for (const kind of ["cz", "high", "extra"] as const)
  test(
    kind + " の演奏中のレア小役は、パートの表示に重ねずナビを出す",
    async ({ page }, info) => {
      await open(page);
      await forceDetails(page, kind, {
        game: "2",
        result: "miss",
        role: "chance",
      });
      await lever(page);
      const nav = page.locator("#bonusOrder[data-rare]");
      await expect(nav).toBeVisible();
      await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
      for (const width of [390, 320]) {
        await page.setViewportSize({ width, height: 844 });
        const [plates, parts] = await Promise.all([
          nav.boundingBox(),
          page.locator(".star-path").boundingBox(),
        ]);
        expect(plates!.y + plates!.height).toBeLessThanOrEqual(parts!.y + 1);
        await page
          .locator(".lcd")
          .screenshot({ path: info.outputPath("part-" + width + ".png") });
      }
      await stops(page);
      await expect(page.locator("#bonusOrder")).toBeHidden();
    },
  );

for (const [flag, settings, games] of [
  ["fail8", { songGame: "3", game: "8", route: "short", prize: "" }, 2],
  ["fail16", { songGame: "3", game: "16", route: "retry", prize: "" }, 2],
  ["fail8", { songGame: "3", game: "8", route: "retry", prize: "" }, 2],
  ["cz", { result: "fail" }, 1],
  ["high", { result: "fail" }, 1],
  [
    "hold",
    { phase: "intro", hold: "", move: "1", holdTotal: "2", holdLeft: "1" },
    2,
  ],
] as const) {
  test(
    flag +
      ("route" in settings ? " " + settings.route : "") +
      " の失敗画面では、びっくりナビが見出しと言葉に重ならない",
    async ({ page }, info) => {
      await open(page);
      await forceDetails(page, flag, settings);
      for (let n = 0; n < games; n++) {
        await lever(page);
        await stops(page);
      }
      // A cherry on the drums could turn the story into a win.
      await forceNext(page, "chance");
      await lever(page);
      const card = page.locator("#failure");
      await expect(card).toBeVisible({ timeout: 7500 });
      const nav = page.locator("#bonusOrder[data-rare]");
      await expect(nav).toBeVisible();
      await expect(card.locator("b")).toHaveCSS("opacity", "1");
      for (const width of [390, 320]) {
        await page.setViewportSize({ width, height: 844 });
        const [plates, title] = await Promise.all([
          nav.boundingBox(),
          card.locator("b").boundingBox(),
        ]);
        expect(plates!.y + plates!.height).toBeLessThanOrEqual(title!.y + 1);
        await page.locator(".lcd").screenshot({
          path: info.outputPath("failure-" + width + ".png"),
        });
      }
    },
  );
}
