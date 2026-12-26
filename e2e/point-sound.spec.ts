import { initial, start, stop } from "../src/engine/game.ts";
import { payingBonus } from "./bonus-entry.ts";
import { expect, test } from "./fixtures.ts";
import { gaugeRun } from "./gauge.ts";
import { seedSave, savedGame } from "./save.ts";
import { observeTakes, playLog, readyTakes } from "./takes.ts";

for (const [role, rate, points, text, tier] of [
  ["bell", 0.5, 0, "+5", ""],
  ["cherry", 0, 0, "+30", "Small"],
  ["strong", 0, 0, "+100", "Medium"],
  ["strong", 0.999, 0, "+300", "Large"],
  ["middleCherry", 0.5, 995, "MAX", "Large"],
] as const) {
  test(
    "ポイントの中央表示と上乗せ音を第3停止で一度だけ出す " + text,
    async ({ page }) => {
      const s = initial();
      payingBonus(s, "double");
      expect(start(s, "miss", () => 0.5)).toBe(true);
      for (const i of [0, 1, 2]) expect(stop(s, i)).toBe(true);
      s.points = points;
      expect(start(s, role, () => rate)).toBe(true);
      const now = Date.UTC(2026, 4, 18);
      await page.clock.install({ time: now });
      await page.clock.pauseAt(now + 30000);
      await observeTakes(page);
      await seedSave(
        page,
        { s, sound: true, levels: { fx: 55, music: 0 } },
        0.5,
      );
      await page.goto("/");
      await readyTakes(page);
      const log = async () =>
        (await playLog(page)).filter((t) => t.key.startsWith("overlay"));
      const order = s.spin!.nav ?? [0, 1, 2];
      for (const reel of order.slice(0, 2))
        await page.keyboard.press(String(reel + 1));
      expect(await log()).toEqual([]);
      const award = page.locator("#pointGain");
      await expect(award).toHaveCount(0);
      await page.keyboard.press(String(order[2] + 1));
      if (role === "middleCherry") {
        await expect(page.locator("#parody")).toHaveAttribute(
          "data-id",
          "shop",
        );
        expect((await savedGame(page)).points).toBe(1000);
        await expect(award).toHaveCount(0);
        expect(await log()).toEqual([]);
        return;
      }
      await expect(award).toHaveText(text);
      const plays = await log();
      if (!tier) {
        expect(plays).toEqual([]);
        await expect(award).not.toHaveAttribute("data-center", "");
        return;
      }
      const intro = { Small: "A", Medium: "B", Large: "C" }[tier];
      expect(plays.map((t) => t.key)).toEqual([
        "overlayIntro" + intro + "Half",
        "overlayResult" + tier + "B",
      ]);
      expect(Math.abs(plays[1].at - plays[0].at - 500)).toBeLessThan(50);
      await expect(award).toHaveAttribute("data-center", "");
      const meter = page.locator("#points b");
      await expect(meter).toHaveText((points % 100) + "/100");
      await page.clock.runFor(720);
      await expect(award).toHaveCount(0);
      const { rest } = gaugeRun(points, Number(text), 720);
      await page.clock.runFor(rest - 720);
      await expect(meter).toHaveText(text === "+30" ? "30/100" : "0/100");
      expect((await savedGame(page)).points).toBe(Number(text));
      expect(await log()).toHaveLength(2);
      await page.reload();
      await expect(award).toHaveCount(0);
      expect(await log()).toHaveLength(0);
    },
  );
}

for (const hit of [false, true]) {
  test(
    "宝箱の開封音は一度だけ " + (hit ? "当たりと空が混在" : "空のみ"),
    async ({ page }) => {
      const s = initial();
      payingBonus(s, "double");
      expect(start(s, "miss", () => 0.5)).toBe(true);
      for (const i of [0, 1, 2]) expect(stop(s, i)).toBe(true);
      s.points = 95;
      expect(start(s, hit ? "strong" : "bell", () => (hit ? 0.999 : 0.5))).toBe(
        true,
      );
      const now = Date.UTC(2026, 4, 18);
      await page.clock.install({ time: now });
      await page.clock.pauseAt(now + 30000);
      await observeTakes(page);
      await seedSave(
        page,
        { s, sound: true, levels: { fx: 55, music: 0 } },
        0.5,
      );
      await page.goto("/");
      await readyTakes(page);
      for (const reel of s.spin!.nav ?? [0, 1, 2])
        await page.keyboard.press(String(reel + 1));
      const log = async () =>
        (await playLog(page)).filter((t) =>
          ["giftMiss", "overlayIntroAHalf", "overlayResultSmallA"].includes(
            t.key,
          ),
        );
      // The lids move 710ms after the last chest has left the ring.
      const { launch } = hit ? gaugeRun(95, 300, 720) : gaugeRun(95, 5, 500);
      await page.clock.runFor(launch + (hit ? 339 : 839));
      expect(await log()).toHaveLength(0);
      await page.clock.runFor(1);
      const takes = await log();
      expect(takes.map((t) => t.key)).toEqual(
        hit ? ["overlayIntroAHalf", "overlayResultSmallA"] : ["giftMiss"],
      );
      if (hit)
        expect(Math.abs(takes[1].at - takes[0].at - 500)).toBeLessThan(50);
      await page.clock.runFor(2100);
      expect(await log()).toHaveLength(takes.length);
      await page.reload();
      await page.clock.runFor(2400);
      expect(await log()).toHaveLength(0);
    },
  );
}
