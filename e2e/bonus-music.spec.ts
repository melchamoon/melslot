import type { Page } from "@playwright/test";
import { bonusTracks } from "../src/bonus-track.ts";
import { initial, start, stop as land } from "../src/engine/game.ts";
import { spinAfterReveal } from "./award-controls.ts";
import { enterBonus } from "./bonus-entry.ts";
import { forceDetails, forceNext, openDebug } from "./debug.ts";
import { test, expect } from "./fixtures.ts";
import { checkSong, listen, mix, played } from "./music-loop.ts";
import { playToTotal } from "./sky-stage.ts";

const lever = (page: Page) => page.click("#lowerPanel");
async function stop(page: Page, order = "123") {
  for (const key of order) await page.keyboard.press(key);
  await expect(page.locator(".spinning")).toHaveCount(0);
}
async function turn(page: Page, flag?: string) {
  if (flag) await forceNext(page, flag);
  await lever(page);
  await spinAfterReveal(page);
  await stop(page);
}
const songs = async (page: Page) =>
  (await played(page)).filter((entry) => entry.seconds > 100);

test.use({ viewport: { width: 1280, height: 820 } });
test.beforeEach(async ({ page }) => {
  await listen(page);
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.goto("/");
  await page.click("#menu");
  await page.click("#ok");
});

for (const [kind, mode, tempo] of [
  ["bonus", "singleBonus", 120],
  ["double", "originalBonus", 155],
  ["blue", "blueBonus", 155],
] as const) {
  test(
    "LIVE JUDGEの判定まで先読みせず、7の種類ごとの曲を一度だけ再生 " + kind,
    async ({ page }) => {
      const requests: string[] = [];
      page.on("request", (request) => {
        const url = new URL(request.url());
        if (url.pathname.endsWith(".encore")) requests.push(url.pathname);
      });
      await forceDetails(page, "judge", { kind });
      await turn(page);
      await expect(page.locator("#suspense")).toBeVisible();
      await turn(page);
      await expect(
        page.locator("#awardArt[data-confirmed][data-kind=judge]"),
      ).toBeVisible();
      await turn(page);
      const judge = page.locator("#judgeView");
      await expect(judge).toHaveAttribute("data-step", "ready");
      expect(requests).toEqual([]);
      expect(await songs(page)).toEqual([]);

      await lever(page);
      const frame = page.locator(".frame");
      if (kind === "blue") {
        // The reversal is silent. The payout song meets the landed sevens.
        await expect(frame).toHaveAttribute("data-reveal", "align");
        expect(await songs(page)).toEqual([]);
      }
      await expect(judge).toHaveAttribute("data-kind", kind);
      if (kind === "blue") {
        await expect(frame).toHaveAttribute("data-reveal", "seven");
        await checkSong(page, mode);
        await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
        // The stage brings a song of its own, then the payout song returns.
        const landed = await played(page);
        await lever(page);
        await playToTotal(page);
        const added = (await played(page)).slice(landed.length);
        expect(added.map(({ loop }) => Math.round(loop))).toEqual([19]);
        await turn(page, "replay");
      }
      await checkSong(page, mode);
      await expect(page.locator("main")).toHaveCSS(
        "--beat",
        60000 / tempo + "ms",
      );
      await expect(page.locator(".frame[data-reveal]")).toHaveCount(0, {
        timeout: 10000,
      });
      const first = await played(page);
      expect(await songs(page)).toHaveLength(kind === "blue" ? 2 : 1);
      await turn(page, "replay");
      await turn(page, "bell");
      await expect(judge).toBeHidden();
      expect(await played(page)).toEqual(first);
      expect(requests).toHaveLength(1);

      if (kind === "double") return;
      // The three angle buttons are camera choices, not song choices.
      const clip = kind === "blue" ? "stage-guitar" : "stage-duo";
      await openDebug(page, "films");
      await page.click('[data-preview="' + clip + '"]');
      const video = page.locator(".lcd > video");
      // Capture the live film on the same Web Audio start as the loop.
      // A short clip may have ended before the next Playwright round trip.
      const preview = async () => (await songs(page)).filter((e) => e.preview);
      await expect
        .poll(async () => (await preview()).length)
        .toBeGreaterThan(0);
      const track = bonusTracks[mode];
      await mix(page, 0.69);
      for (const entry of await preview()) {
        expect(entry.preview?.clip).toBe("./assets/" + clip + ".mp4");
        expect(entry.preview?.speed).toBeCloseTo(tempo / 120, 5);
        expect(Math.abs(entry.loop - track.duration)).toBeLessThan(0.15);
        expect(entry.muted).toBe(true);
      }
      await video.evaluate((v: HTMLVideoElement) => {
        if (!v.hidden) v.click();
      });
      await expect(video).toBeHidden();
      await checkSong(page, mode);
    },
  );
}

test("赤7シングルが終了したら消音し、次の青7の確定画面を経てから曲を切り替える", async ({
  page,
}) => {
  // A decided seven keeps its full amount until its first paid game.
  const s = enterBonus(initial(), "bonus");
  expect(start(s, "common", () => 0.98)).toBe(true);
  for (const i of [0, 1, 2]) expect(land(s, i)).toBe(true);
  s.left = 16;
  s.track = "drum";
  await page.evaluate((state) => {
    const saved = JSON.parse(window.testSave.getItem("melslot.v3") ?? "{}");
    window.testSave.setItem(
      "melslot.v3",
      JSON.stringify({ levels: {}, sound: true, ...saved, s: state }),
    );
  }, s);
  await page.reload();
  await turn(page, "bell");
  await forceNext(page, "bell");
  await lever(page);
  await checkSong(page, "singleBonus");
  await stop(page);
  await lever(page);
  await expect(page.locator("#bonusResult")).toBeVisible();
  const first = await songs(page);
  expect(first).toHaveLength(1);
  await expect
    .poll(() => page.evaluate(() => window.tails.at(-1)))
    .toBeLessThanOrEqual(0);
  await forceDetails(page, "judge", { kind: "blue" });
  await turn(page);
  await expect(page.locator("#suspense")).toBeVisible();
  await turn(page, "miss");
  await expect(page.locator("#awardArt[data-confirmed]")).toBeVisible();
  expect(await songs(page)).toEqual(first);
  await turn(page, "miss");
  await expect(page.locator("#judgeView")).toHaveAttribute(
    "data-step",
    "ready",
  );
  expect(await songs(page)).toEqual(first);
  await lever(page);
  await expect(page.locator("#judgeView")).toHaveAttribute(
    "data-step",
    "seven",
  );
  await checkSong(page, "blueBonus");
  const landed = await songs(page);
  expect(landed).toHaveLength(2);
  await lever(page);
  await playToTotal(page);
  expect(await songs(page)).toEqual(landed);
  await lever(page);
  await checkSong(page, "blueBonus");
  expect(await songs(page)).toHaveLength(3);
});
