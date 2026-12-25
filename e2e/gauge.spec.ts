import type { Page } from "@playwright/test";
import { initial, start, stop } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import { payingBonus } from "./bonus-entry.ts";
import { expect, test } from "./fixtures.ts";
import { gaugeRun, ringColor } from "./gauge.ts";
import { seedSave } from "./save.ts";

function paying(extra: Partial<GameState>) {
  const s = initial();
  payingBonus(s, "double");
  expect(start(s, "miss", () => 0.5)).toBe(true);
  for (const reel of [0, 1, 2]) expect(stop(s, reel)).toBe(true);
  return Object.assign(s, extra);
}
async function open(page: Page, s: GameState) {
  const now = Date.UTC(2026, 4, 18);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 30000);
  await seedSave(page, { s, sound: false, levels: {} }, 0.5);
  await page.goto("/");
}

test("+300は止まらずに3周を走り抜け、満ちるたびに宝箱を1つずつ送り出す", async ({
  page,
}) => {
  const s = paying({ points: 50 });
  expect(start(s, "strong", () => 0.999)).toBe(true);
  expect(s.spin!.points!.gain).toBe(300);
  await open(page, s);
  await expect(page.locator(".reel.spinning")).toHaveCount(3);
  for (const reel of s.spin!.nav ?? [0, 1, 2])
    await page.keyboard.press(String(reel + 1));
  await expect(page.locator("#pointGain")).toHaveText("+300");
  await page.clock.runFor(720);
  await expect(page.locator("#pointGain")).toHaveCount(0);
  const digits = page.locator("#points b > span");
  await expect(digits).toHaveText("50");
  const { rest, launches } = gaugeRun(50, 300, 720);
  const shown: number[] = [50];
  for (let at = 720; at < rest; at += 16) {
    await page.clock.runFor(16);
    shown.push(Number(await digits.textContent()));
  }
  const laps = shown.filter((value, i) => i && value < shown[i - 1]);
  expect(laps).toHaveLength(launches.length);
  expect(shown.at(-1)).toBe(50);
  // Nothing holds the ring at a full turn, or anywhere but near the end.
  const early = shown.slice(2, Math.floor(shown.length * 0.75));
  for (const [i, value] of early.entries())
    if (i) expect(value).not.toBe(early[i - 1]);
  await expect(page.locator("#points")).toHaveAttribute("aria-valuenow", "50");
});

test("輪は通常が青、加速が赤い炎、超加速とMAXが金になる", async ({ page }) => {
  const s = paying({ points: 160 });
  await open(page, s);
  const show = async (extra: Partial<GameState>) => {
    await page.evaluate(
      (state) => {
        window.testSave.setItem(
          "melslot.v3",
          JSON.stringify({ s: state, sound: false, levels: {} }),
        );
      },
      { ...s, ...extra },
    );
    await page.reload();
  };
  const meter = page.locator("#points");
  // A band and the light round it, away from the tip and the chest.
  const light = () => ringColor(page, 32.5);
  await expect.poll(async () => (await light()).blue).toBeGreaterThan(180);
  expect((await light()).red).toBeLessThan((await light()).blue);
  await show({ accel: 1, accelLeft: 3 });
  await expect(meter).toHaveAttribute("data-speed", "1");
  await expect.poll(async () => (await light()).red).toBeGreaterThan(200);
  const fire = await light();
  expect(fire.red).toBeGreaterThan(fire.blue + 60);
  await show({ accel: 2, accelLeft: 3 });
  await expect(meter).toHaveAttribute("data-speed", "2");
  await expect.poll(async () => (await light()).green).toBeGreaterThan(80);
  const gold = await light();
  expect(gold.red).toBeGreaterThan(gold.blue + 40);
  await show({ points: 1000 });
  await expect(meter.locator("b")).toHaveText("MAX");
  await expect(page.locator("#gifts")).toBeHidden();
  await expect.poll(async () => (await light()).red).toBeGreaterThan(150);
  const full = await light();
  expect(full.red).toBeGreaterThan(full.blue + 40);
});

test("動きを減らす設定では、輪を走らせず到着と同時に合計を示す", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const s = paying({ points: 50 });
  expect(start(s, "cherry", () => 0)).toBe(true);
  await open(page, s);
  for (const reel of s.spin!.nav ?? [0, 1, 2])
    await page.keyboard.press(String(reel + 1));
  const label = page.locator("#points b");
  await expect(label).toHaveText("50/100");
  await page.clock.runFor(720);
  await expect(label).toHaveText("80/100");
});
