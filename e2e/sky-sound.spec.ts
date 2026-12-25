import { pathToFileURL } from "node:url";
import type { Page } from "@playwright/test";
import type { GameState } from "../src/engine/types.ts";
import { parts, skyPickup } from "../src/zone-score.ts";
import {
  registerBufferStartObserver,
  type OnBufferStart,
} from "./buffer-start.ts";
import { expect, test } from "./fixtures.ts";
import { checkSong, listen, played as music } from "./music-loop.ts";
import { savedGame, seedSave } from "./save.ts";
import {
  blueSevens,
  loadedTubes,
  playToTotal,
  skyView,
  stageReady,
} from "./sky-stage.ts";
import { observeTakes, playLog, readyTakes, strikeLog } from "./takes.ts";

declare global {
  interface Window {
    hits: { frames: number; loop: boolean }[];
  }
}
const roll = 0.98;
const pull = (page: Page) => page.click("#lowerPanel");
const strikes = async (page: Page) =>
  (await strikeLog(page)).map(({ cue }) => cue);
const cabinetStops = async (page: Page) =>
  (await playLog(page)).filter(({ key }) => key === "reelStop").length;

async function open(page: Page, s: GameState) {
  await listen(page);
  await observeTakes(page);
  await seedSave(page, { s, sound: true }, roll);
  await page.goto("/");
  await ready(page);
}
async function ready(page: Page) {
  await readyTakes(page);
  await stageReady(page);
}
async function stageSong(page: Page) {
  const { beats, bpm } = parts.starMine;
  await expect.poll(async () => (await music(page)).length).toBe(1);
  const [song] = await music(page);
  expect(song.loop).toBeCloseTo((60 * beats) / bpm, 2);
  expect(song).toMatchObject({ stereo: true, muted: true, offset: 0 });
  await expect(page.locator("main")).toHaveCSS("--beat", 60000 / bpm + "ms");
}

test("STAR MINEは専用の曲と打音で進み、再読み込みでは繰り返さず、次のレバーでボーナスの曲へ移る", async ({
  page,
}) => {
  await open(page, blueSevens());
  expect(await music(page)).toEqual([]);
  expect(await strikes(page)).toEqual([]);
  await pull(page);
  await stageSong(page);
  for (const key of "13") {
    const before = (await strikes(page)).length;
    await page.keyboard.press(key);
    // A drum under the finger, then the shell that lands in its tube.
    await expect
      .poll(async () => (await strikes(page)).slice(before))
      .toEqual(["tomMid", "kick", "chime"]);
  }
  expect(await cabinetStops(page)).toBe(0);

  // The game goes on where it was. No sound of it is played again.
  const { spin } = await savedGame(page);
  await page.reload();
  await ready(page);
  expect((await savedGame(page)).spin).toEqual(spin);
  await page.waitForTimeout(400);
  expect(await strikes(page)).toEqual([]);
  expect(await music(page)).toEqual([]);
  await page.keyboard.press("2");
  await stageSong(page);
  expect((await strikes(page))[0]).toBe("tomMid");

  await pull(page);
  await playToTotal(page);
  expect(await music(page)).toHaveLength(1);
  expect(await cabinetStops(page)).toBe(0);
  // Nine shells of 50, the closing one of 250 and the card.
  const show = await strikes(page);
  const count = (cue: string) => show.filter((name) => name === cue).length;
  expect(count("whistle")).toBe(9);
  expect(count("burst")).toBe(9);
  expect(count("soar")).toBe(1);
  expect(count("rainbow")).toBe(1);
  expect(show.slice(-1)).toEqual(["finale"]);
  await pull(page);
  await checkSong(page, "blueBonus");
  expect(await music(page)).toHaveLength(2);
  for (const key of "123") await page.keyboard.press(key);
  expect(await cabinetStops(page)).toBe(3);
  expect(await strikes(page)).toEqual(show);
});

test("締めの大玉は、爆発と結果の音を同じ時刻に鳴らし、曲の拍に合わせる", async ({
  page,
}) => {
  await open(page, loadedTubes());
  await pull(page);
  await stageSong(page);
  await page.waitForTimeout(600);
  for (const key of "123") await page.keyboard.press(key);
  await expect
    .poll(async () => (await strikes(page)).includes("rainbow"))
    .toBe(true);
  const log = await strikeLog(page);
  // The recordings begin at different moments so that their attacks meet.
  const at = (cue: string) => log.findLast((strike) => strike.cue === cue)!.at;
  expect(Math.abs(at("boom") - at("rainbow"))).toBeLessThan(120);
  expect(at("soar")).toBeLessThan(at("boom") - 900);
  expect(skyPickup).toBeLessThan(0.02);
});

test("消音中の打音は後から鳴らさず、戻した次の操作から鳴る", async ({
  page,
}) => {
  await open(page, blueSevens());
  await pull(page);
  await stageSong(page);
  await page.click("#sound");
  const before = await strikes(page);
  for (const key of "123") await page.keyboard.press(key);
  await page.waitForTimeout(600);
  expect(await strikes(page)).toEqual(before);
  await pull(page);
  await page.click("#sound");
  await page.waitForTimeout(400);
  expect(await strikes(page)).toEqual(before);
  await page.keyboard.press("1");
  expect((await strikes(page))[before.length]).toBe("tomMid");
});

test("楽曲パックが届かないときも、上乗せは最後まで進んで払い出しの曲へ移る", async ({
  page,
}) => {
  await page.route("**/stage*.score", (route) => route.abort());
  await open(page, blueSevens());
  await pull(page);
  await playToTotal(page);
  expect((await strikes(page)).length).toBeGreaterThan(0);
  await pull(page);
  await expect(page.locator("#bonusStart")).toBeVisible();
  await checkSong(page, "blueBonus");
});

function countHits(onStart: OnBufferStart) {
  window.hits = [];
  onStart(({ buffer, loop }) => {
    window.hits.push({ frames: buffer?.length ?? 0, loop });
  });
}

test("単体HTMLにも上乗せの曲と打音が入り、通信なしで鳴る", async ({
  page,
  context,
}) => {
  await context.setOffline(true);
  await listen(page);
  await observeTakes(page);
  await registerBufferStartObserver(page, countHits);
  await seedSave(page, { s: blueSevens(true), sound: true }, roll);
  await page.goto(pathToFileURL("standalone/melslot.html").href);
  // The effects are decoded after the cabinet is there. The stage drops a
  // strike that is not ready yet.
  await ready(page);
  await expect(page.locator("#debugPanel")).toHaveCount(0);
  await pull(page);
  await stageSong(page);
  const hits = () =>
    page.evaluate(() =>
      window.hits.filter(({ loop }) => !loop).map(({ frames }) => frames),
    );
  for (const key of "132") {
    const before = (await hits()).length;
    await page.keyboard.press(key);
    const [drum] = (await hits()).slice(before);
    // Not the strike of the cabinet's own reel stop.
    expect(drum).toBeGreaterThan(0);
    expect(drum).not.toBe(88200);
  }
  await expect(page.locator(skyView)).toHaveAttribute("data-state", "rest", {
    timeout: 15_000,
  });
  expect((await savedGame(page)).amount).toMatchObject({ games: 1, value: 0 });
});
