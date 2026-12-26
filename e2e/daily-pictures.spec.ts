import { dailyLocations, isDailyPlace } from "../src/daily-stage.ts";
import { initial } from "../src/engine/game.ts";
import { pictures } from "../src/outing.ts";
import { expect, test } from "./fixtures.ts";
import { pictureLoaded } from "./pictures.ts";

for (const place of Object.keys(dailyLocations).filter(isDailyPlace)) {
  test("通常背景を6方向に切り替えて復元 " + place, async ({ page }, info) => {
    await page.addInitScript(() => {
      Math.random = () => 0.98;
    });
    await page.goto("/");
    const cabinet = page.locator("main");
    const deck = page.locator("#backdrop");
    const alt = place === "duo" || place === "river";
    for (const [art, , base] of pictures[place])
      for (const [to, , file] of pictures[place]) {
        if (art === to) continue;
        const state = {
          ...initial({
            place,
            remaining: 40,
            pending: false,
            outing: { art, next: [to], remaining: 0 },
          }),
          games: 160,
          since: 160,
          at: 1,
          talks: { recent: [], last: 160 },
          scenery: { place, alt },
        };
        await page.evaluate(
          (s) =>
            window.testSave.setItem(
              "melslot.v3",
              JSON.stringify({ s, sound: false, levels: {} }),
            ),
          state,
        );
        await page.reload();
        const source = (name: string) =>
          name + (alt && name === pictures[place][0][2] ? "-2" : "");
        const match = (name: string) =>
          new RegExp("/" + source(name) + "[.]jpg");
        await expect(deck).toHaveCSS("background-image", match(base));
        await expect(cabinet).toHaveAttribute("data-outing", art);
        if (art !== pictures[place][0][0])
          await expect(deck.locator(".normal-atmosphere")).toHaveCount(0);
        await pictureLoaded(page, source(file));
        await page.keyboard.press("Space");
        const layer = deck.locator(".outing-view");
        await expect(layer).toHaveAttribute("data-art", to);
        expect(
          await layer.evaluate((el) => {
            const [fade] = el.getAnimations();
            fade.pause();
            fade.currentTime = 750;
            return Number(getComputedStyle(el).opacity);
          }),
        ).toBeCloseTo(0.5, 1);
        await page
          .locator(".lcd")
          .screenshot({ path: info.outputPath(art + "-" + to + ".png") });
        if (to === pictures[place][1][0]) {
          await page.reload();
          await expect(layer).toHaveCount(0);
        } else await layer.evaluate((el) => el.getAnimations()[0].finish());
        await expect(cabinet).toHaveAttribute("data-outing", to);
        await expect(deck).toHaveCSS("background-image", match(file));
        await expect(page.locator("#stage")).toHaveText(dailyLocations[place]);
        if (alt) await expect(cabinet).toHaveAttribute("data-scenery", "");
      }
  });
}
