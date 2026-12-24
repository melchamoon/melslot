import type { Page } from "@playwright/test";
import { test, expect, pullLever } from "./fixtures.ts";
import { spinAfterReveal } from "./award-controls.ts";
import { forceDetails, forceNext } from "./debug.ts";
import { checkSong, listen, mix, played, verifyLoop } from "./music-loop.ts";
import { flightView } from "./sky-stage.ts";
import { loopSeconds, openingOf, type Track } from "../src/tracks.ts";

async function turn(page: Page, flag?: string) {
  if (flag) await forceNext(page, flag);
  await pullLever(page);
  await spinAfterReveal(page);
  for (const key of "123") await page.keyboard.press(key);
}
async function verifyLooseLoop(page: Page, track: Track) {
  const seconds = loopSeconds(track);
  await expect
    .poll(async () => (await played(page)).at(-1)?.seconds)
    .toBeCloseTo(seconds, 4);
  const loop = (await played(page)).at(-1)!;
  // A song that decodes while its fill still runs joins it in time.
  const { from, downbeat } = openingOf(track);
  expect(loop.offset).toBeGreaterThanOrEqual(from);
  expect(loop.offset).toBeLessThanOrEqual(downbeat);
  expect(loop).toMatchObject({ gap: 0, stereo: true });
  expect(
    Math.abs(loop.frames - Math.round(loop.rate * seconds)),
  ).toBeLessThanOrEqual(1);
  expect(loop.loop).toBe(loop.seconds);
}
// Every loop that began has been told to stop.
const silent = (page: Page) =>
  page.evaluate(() => window.nowPlaying.length === window.tails.length);
const flightTotal = (page: Page) =>
  expect(page.locator(flightView)).toHaveAttribute("data-state", "total", {
    timeout: 15_000,
  });
// After the LIVE JUDGE win and its confirmed card, open LIVE JUDGE and land a
// red single seven. The next lever is its first paid game.
async function decideSeven(page: Page) {
  await pullLever(page);
  await expect(page.locator("#judgeView")).toHaveAttribute(
    "data-step",
    "ready",
  );
  await page.click("#lowerPanel");
  await expect(page.locator("#judgeView")).toHaveAttribute(
    "data-step",
    "seven",
  );
}
test.beforeEach(async ({ page }) => {
  await listen(page);
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.goto("/");
  await page.click("#menu");
  await page.click("#ok");
});

test("誘いの間は町の曲のまま。特訓場で専用曲に替わり、滞在と設定の開閉ではつなぎ、日常へ戻ると町の曲", async ({
  page,
}) => {
  await forceDetails(page, "boost", { boostPhase: "first", boost: "2" });
  await turn(page);
  await verifyLooseLoop(page, "normal");
  await mix(page, 0.4);
  const normal = await played(page);
  await turn(page, "miss");
  expect(await played(page)).toEqual(normal);
  await turn(page, "miss");
  await expect(page.locator("#stage")).toHaveText("秘密の特訓場");
  await verifyLooseLoop(page, "training");
  await mix(page, 0.63);
  const training = await played(page);
  await turn(page, "miss");
  await expect(page.locator("#stage")).toHaveText("秘密の特訓場");
  expect(await played(page)).toEqual(training);
  await page.click("#menu");
  await expect(page.locator("#music")).toHaveValue("36");
  await expect(page.locator("#fx")).toHaveValue("65");
  await page.keyboard.press("Escape");
  await mix(page, 0.63);
  expect(await played(page)).toEqual(training);
  await turn(page, "miss");
  await expect(page.locator("#stage")).not.toHaveText("秘密の特訓場");
  await verifyLooseLoop(page, "normal");
});

test("見送りでは町の曲を最後まで替えない", async ({ page }) => {
  await forceDetails(page, "boost", { boostPhase: "miss" });
  await turn(page);
  await verifyLooseLoop(page, "normal");
  const normal = await played(page);
  for (let i = 0; i < 3; i++) await turn(page, "miss");
  expect(await played(page)).toEqual(normal);
  await mix(page, 0.4);
});
test("CZと超は曲をつなぎ、上位CZのレバーで和楽器に切り替える", async ({
  page,
}) => {
  await turn(page, "cz");
  await expect(page.locator("#suspense")).toBeVisible();
  await expect.poll(async () => (await played(page)).length).toBe(1);
  await turn(page);
  await verifyLoop(page, 1881600);
  await mix(page, 0.82);
  const once = await played(page);
  await turn(page, "high");
  await turn(page);
  await turn(page, "extra");
  await expect(page.locator("#suspense")).toBeVisible();
  expect(await played(page)).toEqual(once);
  await turn(page);
  await verifyLoop(page, 1638814);
  await mix(page, 0.68);
  const wagakki = await played(page);
  await turn(page, "common");
  await turn(page, "replay");
  expect(await played(page)).toEqual(wagakki);
  const tails = await page.evaluate(() => window.tails);
  expect(tails).toHaveLength(2);
  for (const t of tails) expect(t).toBeCloseTo(0.25, 1);
});
for (const kind of ["cz", "high"])
  test(
    kind +
      " の成功は確定画面が開いてから開演前の曲。次のレバーでプロローグBONUSの曲",
    async ({ page }) => {
      await forceDetails(page, kind, { result: "now" });
      await turn(page);
      await verifyLoop(page, 1881600);
      const session = await played(page);
      await pullLever(page);
      // The reversal has only its own sound.
      await expect(page.locator(".light-guide")).toBeVisible();
      expect(await played(page)).toEqual(session);
      await spinAfterReveal(page);
      await expect(page.locator("#awardArt strong")).toHaveText("ボーナス確定");
      await verifyLooseLoop(page, "judgeIntro");
      const card = await played(page);
      expect(card.slice(0, -1)).toEqual(session);
      for (const key of "123") await page.keyboard.press(key);
      await expect(page.locator(".spinning")).toHaveCount(0);
      expect(await played(page)).toEqual(card);
      await pullLever(page);
      await checkSong(page, "prologueBonus");
      expect((await played(page)).slice(0, -1)).toEqual(card);
    },
  );
test("プロローグからSTを経て赤7シングルへ。区間ごとの曲を維持", async ({
  page,
}) => {
  await page.clock.install();
  await forceDetails(page, "at", { phase: "opening", left: "1" });
  await turn(page);
  await turn(page, "miss");
  await forceNext(page, "bell");
  await pullLever(page);
  await checkSong(page, "prologueBonus");
  await expect(page.locator(".spinning")).toHaveCount(3);
  for (const key of "123") await page.keyboard.press(key);
  await turn(page, "miss");
  await page.clock.fastForward(5250);
  await verifyLoop(page, 2716750);
  await mix(page, 0.76);
  const at = await played(page);
  await forceDetails(page, "judge", { kind: "bonus" });
  await turn(page);
  await expect(page.locator("#suspense")).toBeVisible();
  expect(await played(page)).toEqual(at);
  await turn(page);
  // The confirmed card brings its own song, which LIVE JUDGE cuts off.
  await verifyLooseLoop(page, "judgeIntro");
  const card = await played(page);
  expect(card.slice(0, -1)).toEqual(at);
  await pullLever(page);
  await expect(page.locator("#judgeView")).toHaveAttribute(
    "data-step",
    "ready",
  );
  await expect.poll(() => silent(page)).toBe(true);
  expect(await played(page)).toEqual(card);
  await page.click("#lowerPanel");
  await expect(page.locator("#judgeView")).toHaveAttribute(
    "data-step",
    "seven",
  );
  await turn(page, "miss");
  await checkSong(page, "singleBonus");
  const heard = await played(page);
  await turn(page, "replay");
  await turn(page, "bell");
  expect(await played(page)).toEqual(heard);
});

test("通信失敗後は無音にし、各停止で再取得せず、復帰時に指定曲へ戻る", async ({
  page,
}) => {
  let requests = 0;
  await page.route(/\.score(?:[?#]|$)/, async (route) => {
    requests++;
    if (requests === 1) await route.abort();
    else await route.continue();
  });
  await turn(page, "cz");
  await turn(page);
  const before = await played(page);
  await expect.poll(() => silent(page)).toBe(true);
  await turn(page, "miss");
  expect(await played(page)).toEqual(before);
  expect(requests).toBe(1);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await turn(page, "miss");
  await verifyLoop(page, 1881600);
  expect(requests).toBe(2);
});

test("課題曲の取得に失敗しても練習曲を止め、通信復帰後に課題曲を再開する", async ({
  page,
}) => {
  let unavailable = true;
  await page.route(/\/audio\/songDrum\.mp3(?:[?#]|$)/, (route) =>
    unavailable ? route.abort() : route.continue(),
  );
  await forceDetails(page, "practice8", { game: "7", track: "drum" });
  await turn(page);
  await turn(page);
  await verifyLoop(page, 1451521);
  await turn(page);
  const rehearsal = await played(page);
  await turn(page);
  await expect(page.locator("main")).toHaveAttribute("data-music", "songDrum");
  await expect.poll(() => silent(page)).toBe(true);
  expect(await played(page)).toEqual(rehearsal);
  unavailable = false;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await turn(page);
  await verifyLooseLoop(page, "songDrum");
});

test("DUAL DRIVEの確定中は開演前の曲と先読みだけ。合計の画面まで専用曲、払い出しのレバーで従来曲", async ({
  page,
}) => {
  const requests: string[] = [];
  await page.route(/\.encore(?:[?#]|$)/, async (route) => {
    const name = new URL(route.request().url()).pathname.split("/").at(-1)!;
    // Strip only Vite's eight-character content hash, not the recording type.
    requests.push(name.replace(/-[\w-]{8}(?=\.encore$)/, ""));
    await route.continue();
  });
  await turn(page, "legend");
  await expect(page.locator("#suspense")).toBeVisible();
  expect(requests).toEqual([]);
  await turn(page, "bell");
  await expect.poll(() => requests).toEqual(["dual-drive.encore"]);
  await verifyLooseLoop(page, "judgeIntro");
  expect((await played(page)).some((e) => e.seconds > 100)).toBe(false);
  await pullLever(page);
  await expect(page.locator("#judgeView")).toHaveAttribute(
    "data-step",
    "ready",
  );
  await page.click("#lowerPanel");
  await expect(page.locator("#driveEntry")).toBeVisible();
  await expect(page.locator("#driveEntry")).toHaveCount(0, { timeout: 8000 });
  await turn(page, "bell");
  await checkSong(page, "driveBonus");
  await expect(page.locator("main")).toHaveCSS("--beat", 60000 / 165 + "ms");
  const heard = await played(page);
  await expect(page.locator(flightView)).toBeVisible();
  for (let i = 0; i < 9; i++) await turn(page, "common");
  await turn(page, "miss");
  await flightTotal(page);
  expect(await played(page)).toEqual(heard);
  await forceNext(page, "bell");
  await page.click("#lowerPanel");
  await expect(page.locator("#stage")).toHaveText("DUAL BONUS");
  await checkSong(page, "originalBonus");
  const payout = await played(page);
  expect(payout).toHaveLength(heard.length + 1);
  for (const key of "123") await page.keyboard.press(key);
  await turn(page, "replay");
  expect(await played(page)).toEqual(payout);
  expect(requests).toEqual(["dual-drive.encore", "bonus.encore"]);
});

test("DUAL DRIVE途中の再読込は専用曲を一度だけ復帰、合計画面の次レバーで従来曲", async ({
  page,
}) => {
  await turn(page, "legend");
  await turn(page, "common");
  await pullLever(page);
  await expect(page.locator("#judgeView")).toHaveAttribute(
    "data-step",
    "ready",
  );
  await page.click("#lowerPanel");
  await expect(page.locator("#driveEntry")).toBeVisible();
  await expect(page.locator("#driveEntry")).toHaveCount(0, { timeout: 8000 });
  for (let i = 0; i < 10; i++) await turn(page, "common");
  await forceNext(page, "miss");
  await page.click("#lowerPanel");
  await page.locator(".stops button").nth(0).click();
  await page.reload();
  await expect(page.locator(".spinning")).toHaveCount(2);
  await page.locator(".stops button").nth(2).click();
  await checkSong(page, "driveBonus");
  const restored = await played(page);
  expect(restored.filter((loop) => loop.seconds > 100)).toHaveLength(1);
  await page.locator(".stops button").nth(1).click();
  await flightTotal(page);
  expect(await played(page)).toEqual(restored);
  await page.reload();
  await flightTotal(page);
  await forceNext(page, "common");
  await page.click("#lowerPanel");
  await checkSong(page, "originalBonus");
  await expect(page.locator("#stage")).toHaveText("DUAL BONUS");
  // A decoder left over from the total screen must not replace the payout.
  const paid = await played(page);
  for (const key of "123") await page.keyboard.press(key);
  expect(await played(page)).toEqual(paid);
});
test("赤7シングルの通信失敗時は無音、online復帰で専用曲を一度だけ再開", async ({
  page,
}) => {
  let requests = 0;
  await page.route(/\.encore(?:[?#]|$)/, async (route) => {
    if (++requests === 1) await route.abort();
    else await route.continue();
  });
  await forceDetails(page, "judge", { kind: "bonus" });
  await turn(page);
  await turn(page);
  await decideSeven(page);
  await turn(page, "miss");
  const before = await played(page);
  await expect.poll(() => silent(page)).toBe(true);
  expect(before.every((song) => song.seconds < 100)).toBe(true);
  await turn(page, "bell");
  expect(await played(page)).toEqual(before);
  expect(requests).toBe(1);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await turn(page, "miss");
  await checkSong(page, "singleBonus");
  expect((await played(page)).slice(before.length)).toHaveLength(1);
  expect(requests).toBe(2);
});

test("夜の公園では会話や停止で曲を戻さず、再読込後も公園の最終停止まで続ける", async ({
  page,
}) => {
  await forceDetails(page, "park", {
    gate: "101",
    left: "4",
    destination: "practice",
    tone: "red",
  });
  await turn(page);
  await verifyLoop(page, 2194245);
  await mix(page, 0.34);
  const park = await played(page);
  await expect(page.locator("main")).toHaveCSS("--beat", 60000 / 82 + "ms");
  await turn(page, "miss");
  await page.click("#lowerPanel");
  await page.keyboard.press("2");
  expect(await played(page)).toEqual(park);
  await page.reload();
  await expect(page.locator("#stage")).toHaveText("夜の公園");
  await page.keyboard.press("1");
  await verifyLoop(page, 2194245);
  await mix(page, 0.34);
  const resumed = await played(page);
  await page.keyboard.press("3");
  await turn(page, "miss");
  await expect(page.locator("#stage")).toHaveText("夜の公園");
  expect(await played(page)).toEqual(resumed);
  await turn(page, "miss");
  await verifyLoop(page, 1451521);
  await mix(page, 0.74);
  await expect(page.locator("main")).toHaveAttribute("data-music", "chance");
});

test("公園で通信に失敗した場合は無音、オンライン復帰で専用曲へ移る", async ({
  page,
}) => {
  let requests = 0;
  await page.route(/\.score(?:[?#]|$)/, async (route) => {
    if (++requests === 1) await route.abort();
    else await route.continue();
  });
  await turn(page, "park");
  await expect.poll(() => requests).toBe(1);
  const before = await played(page);
  await expect.poll(() => silent(page)).toBe(true);
  await turn(page);
  expect(await played(page)).toEqual(before);
  expect(requests).toBe(1);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await turn(page);
  await verifyLoop(page, 2194245);
  await mix(page, 0.34);
  expect(requests).toBe(2);
});
