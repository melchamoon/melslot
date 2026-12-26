import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures.ts";
import { seedSave, savedGame } from "./save.ts";
import { initial, start } from "../src/engine/game.ts";
import { progress } from "../src/skills/progress.ts";
import { enterBonus } from "../test/support.ts";

// Sample the actual strip both sides of the stop. A short animation that
// jumps to a different symbol at the press would still look like a skipped lap.
async function press(page: Page, reel: number, time: number) {
  const result = await page
    .locator(".reel")
    .nth(reel)
    .evaluate((node, ms) => {
      if (!(node instanceof HTMLElement)) throw Error("missing reel");
      const spin = node.firstElementChild!.getAnimations()[0];
      spin.pause();
      spin.currentTime = ms;
      const visible = () => {
        const frame = node.getBoundingClientRect();
        return [...node.firstElementChild!.children].flatMap((cell) => {
          const rect = cell.getBoundingClientRect();
          return rect.bottom > frame.top + 1 && rect.top < frame.bottom - 1
            ? [{ symbol: cell.getAttribute("data-symbol"), y: rect.top }]
            : [];
        });
      };
      const before = visible();
      node.click();
      const strip = node.firstElementChild!;
      const landing = strip
        .getAnimations()
        .find((a) => a.id === "reel-landing")!;
      landing.pause();
      landing.currentTime = 0;
      const after = visible();
      const top = strip.getBoundingClientRect().top;
      const duration = Number(landing.effect!.getTiming().duration);
      landing.finish();
      const cells =
        (strip.getBoundingClientRect().top - top) /
        (strip.getBoundingClientRect().height / 3);
      return { before, after, cells, duration };
    }, time);
  expect(result.after.map((c) => c.symbol)).toEqual(
    result.before.map((c) => c.symbol),
  );
  for (const [n, c] of result.before.entries())
    expect(Math.abs(c.y - result.after[n].y)).toBeLessThan(1);
  expect(result.duration).toBeLessThanOrEqual(190);
  return result.cells;
}

function ready() {
  const s = initial();
  s.games = 6500;
  s.at = 1;
  const p = progress(s);
  p.introduced = true;
  p.levels = { waitCut: 1, autoAim: 1 };
  return s;
}

for (const enabled of [false, true])
  test(`おまかせ目押し${enabled ? "ON" : "OFF"}で届くベルを中2・左4・右2コマで止める`, async ({
    page,
  }) => {
    const s = ready();
    if (!enabled) progress(s).off = ["autoAim"];
    enterBonus(s, "bonus");
    expect(start(s, "bell", () => 0.0625)).toBe(true);
    expect(s.spin?.nav).toEqual([1, 0, 2]);
    await seedSave(page, { s, sound: false }, 0.98);
    await page.goto("/");
    for (const [i, time, expected] of [
      [1, 825, 2],
      [0, 1050, 4],
      [2, 1275, 2],
    ])
      expect(await press(page, i, time)).toBeCloseTo(expected, 1);
    expect(await savedGame(page)).toMatchObject({
      pay: 15,
      centers: [1, 1, 1],
    });
  });

test("目押しの達人で離れたチェリーを引き込むときも、押した位置から次の整列までと4コマだけ滑る", async ({
  page,
}) => {
  const s = ready();
  progress(s).levels.aimMaster = 1;
  expect(start(s, "cherry", () => 0.98)).toBe(true);
  await seedSave(page, { s, sound: false }, 0.98);
  await page.goto("/");
  // The next alignment is half a cell away. The left BAR is 10 more cells on.
  expect(await press(page, 0, 731.25)).toBeCloseTo(4.5, 1);
  expect((await savedGame(page)).positions[0]).toBe(16);
  await page.reload();
  await page.keyboard.press("2");
  await page.keyboard.press("3");
  expect(await savedGame(page)).toMatchObject({ lastRole: "cherry", pay: 2 });
});
