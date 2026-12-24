import type { Page } from "@playwright/test";
import { initial, start, stop } from "../src/engine/game.ts";
import { withStory } from "../src/engine/hold-story.ts";
import {
  loopSeconds,
  openingOf,
  pickups,
  songTracks,
  type Track,
} from "../src/tracks.ts";
import type { GameState } from "../src/engine/types.ts";
import { parts } from "../src/zone-score.ts";
import {
  registerBufferStartObserver,
  type OnBufferStart,
} from "./buffer-start.ts";
import { forceDetails, forceNext } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { readLamps } from "./lamps.ts";
import { seedSave } from "./save.ts";
import { observeTakes, playLog, readyTakes } from "./takes.ts";

// Both sides on the audio clock: when an entrance sounded, and the time its
// loop was booked for.
interface Downbeats {
  decoded: number[];
  cues: { key: string; at: number }[];
  loops: {
    seconds: number;
    again: number;
    at: number;
    wait: number;
    offset: number;
  }[];
}
declare global {
  interface Window {
    downbeats: Downbeats;
  }
}
function observeDownbeats(onStart: OnBufferStart) {
  const log: Downbeats = (window.downbeats = {
    decoded: [],
    cues: [],
    loops: [],
  });
  const context = BaseAudioContext.prototype;
  context.decodeAudioData = new Proxy(Reflect.get(context, "decodeAudioData"), {
    apply(fn, ctx: BaseAudioContext, args: [ArrayBuffer]) {
      const task: Promise<AudioBuffer> = Reflect.apply(fn, ctx, args);
      return task.then((buffer) => {
        log.decoded.push(buffer.duration);
        return buffer;
      });
    },
  });
  // Chromium fills one buffer with the pieces of a song.
  const missing = new WeakMap<AudioBuffer, number>();
  const sound = AudioBuffer.prototype;
  sound.copyToChannel = new Proxy(Reflect.get(sound, "copyToChannel"), {
    apply(fn, buffer: AudioBuffer, args: [Float32Array, number, number]) {
      Reflect.apply(fn, buffer, args);
      const { length, numberOfChannels, duration } = buffer;
      const all = length * numberOfChannels;
      const left = (missing.get(buffer) ?? all) - args[0].length;
      missing.set(buffer, left);
      // The last frame of either channel may be rounded away.
      if (left <= numberOfChannels) log.decoded.push(duration);
    },
  });
  onStart((source, [when = 0, offset = 0]) => {
    const now = source.context.currentTime;
    // The clock may pass the booked time before this call reads it.
    const at = when || now;
    const key = window.takes.name(source.buffer);
    if (source.loop)
      log.loops.push({
        seconds: source.loopEnd,
        again: source.loopStart,
        at,
        wait: Math.max(0, at - now),
        offset,
      });
    // A silent head that is skipped still counts.
    else if (key) log.cues.push({ key, at: at - offset });
  });
}
const read = (page: Page) => page.evaluate(() => window.downbeats);
async function open(page: Page, state: Partial<GameState> = {}) {
  await observeTakes(page);
  await registerBufferStartObserver(page, observeDownbeats);
  await seedSave(
    page,
    { s: { ...initial(), ...state }, sound: true, levels: {} },
    0.98,
  );
  await page.goto("/");
  await readyTakes(page);
}
async function turn(page: Page) {
  await page.keyboard.press("Space");
  await expect(page.locator(".spinning")).toHaveCount(3);
  for (const key of "123") await page.keyboard.press(key);
}
// A loop still decoding on the lever would start late on purpose.
async function decoded(page: Page, track: Track) {
  await expect
    .poll(async () =>
      (await read(page)).decoded.some(
        (seconds) => Math.abs(seconds - loopSeconds(track)) < 0.08,
      ),
    )
    .toBe(true);
}
async function loop(page: Page, track: Track) {
  const find = async () =>
    (await read(page)).loops.find(
      ({ seconds }) => Math.abs(seconds - loopSeconds(track)) < 0.01,
    );
  await expect.poll(find).toBeDefined();
  return (await find())!;
}
async function challenge(page: Page, track: keyof typeof songTracks) {
  await forceDetails(page, "practice8", { game: "7", track });
  for (let game = 0; game < 3; game++) await turn(page);
  await decoded(page, songTracks[track]);
  await page.keyboard.press("Space");
  await expect(page.locator("main")).toHaveAttribute(
    "data-music",
    songTracks[track],
  );
  return loop(page, songTracks[track]);
}

for (const [track, cue] of [
  ["drum", "drumEntry"],
  ["guitar", "guitarEntry"],
  ["duo", "duoEntry"],
] as const)
  test(`楽曲チャレンジ（${track}）は開始音のフィルが終わる拍に曲の拍を合わせる`, async ({
    page,
  }) => {
    await open(page);
    const song = await challenge(page, track);
    const { cues } = await read(page);
    const entrance = cues.filter(({ key }) => key === cue);
    expect(entrance).toHaveLength(1);
    const { from, downbeat, again } = openingOf(songTracks[track]);
    // The guitar's recording already runs under the fill, so it may join late.
    // How late depends on how coarsely the browser moves its audio clock. The
    // beat it lands on, below, does not.
    expect(song.offset).toBeGreaterThanOrEqual(from);
    expect(song.offset).toBeLessThan(from + 0.1);
    expect(song.again).toBe(again);
    const landing = song.at - song.offset + downbeat;
    expect(landing - entrance[0].at).toBeCloseTo(pickups[songTracks[track]], 3);
    // A quick first stop keeps the ring. The next lever ends it.
    await page.keyboard.press("1");
    const take = async () =>
      (await playLog(page)).find(({ key }) => key === cue)!;
    expect((await take()).stop).toBeUndefined();
    for (const key of "23") await page.keyboard.press(key);
    await turn(page);
    expect((await take()).stop).toBeDefined();
    expect((await playLog(page)).filter(({ key }) => key === cue)).toHaveLength(
      1,
    );
  });

test("効果音の音量が0なら、課題曲は開始音を待たずに始まる", async ({
  page,
}) => {
  await open(page);
  await page.click("#menu");
  await page.fill("#fx", "0");
  await page.click("#ok");
  const song = await challenge(page, "drum");
  const { from } = openingOf("songDrum");
  expect(song).toMatchObject({ wait: 0, offset: from });
  expect((await read(page)).cues).toEqual([]);
});

test("特訓場は2拍のタムの次の拍から専用曲が始まる", async ({ page }) => {
  await open(page);
  await forceDetails(page, "boost", { boostPhase: "first", boost: "2" });
  await turn(page);
  await forceNext(page, "miss");
  await turn(page);
  await decoded(page, "training");
  await forceNext(page, "common");
  await page.keyboard.press("Space");
  const song = await loop(page, "training");
  const { cues } = await read(page);
  const entrance = cues.filter(({ key }) => key === "power");
  expect(entrance).toHaveLength(1);
  expect(song.offset).toBe(0);
  expect(song.at - entrance[0].at).toBeCloseTo(pickups.training, 2);
});

test("楽曲の失敗画面は、練習が続くかどうかを曲でも筐体の灯りでも明かさない", async ({
  page,
}) => {
  await open(page);
  const loops = async () => (await read(page)).loops;
  /** Waits for that loop to play, by its length in seconds. */
  const plays = (seconds: number) =>
    expect
      .poll(async () => (await loops()).at(-1)?.seconds ?? 0)
      .toBeCloseTo(seconds, 1);
  const { beats, bpm } = parts.rehearsal;
  const practice = (60 * beats) / bpm;
  // The music of the practice has to be ready before it can return in time.
  await forceDetails(page, "practice8", { game: "3" });
  for (let game = 0; game < 2; game++) await turn(page);
  await plays(practice);
  const cabinets = [];
  for (const [route, next] of [
    ["retry", practice],
    ["short", loopSeconds("normal")],
  ] as const) {
    const details = { songGame: "3", game: "8", route, prize: "" };
    await forceDetails(page, "fail8", details);
    for (let game = 0; game < 2; game++) await turn(page);
    await plays(loopSeconds("songDrum"));
    const { length } = await loops();
    // Not even a paid line behind the failure may light them.
    await forceNext(page, "common");
    await turn(page);
    await expect(page.locator("#failure")).toBeVisible();
    await expect(page.locator("main")).toHaveAttribute("data-payout", "bell");
    cabinets.push(await page.evaluate(readLamps));
    await page.keyboard.press("b");
    cabinets.push(await page.evaluate(readLamps));
    expect(await loops()).toHaveLength(length);
    await page.keyboard.press("Space");
    await plays(next);
    for (const key of "123") await page.keyboard.press(key);
    if (route === "short") continue;
    // The practice comes back on the last stroke of the rise.
    const { cues } = await read(page);
    const rise = cues.findLast(({ key }) => key === "practiceRetry")!;
    const song = (await loops())[length];
    expect(song.at - rise.at).toBeCloseTo(pickups.rehearsal - 0.12, 2);
  }
  for (const cabinet of cabinets.slice(1)) expect(cabinet).toEqual(cabinets[0]);
});

test("チャージのレバーは緑と赤で別の音。青と必殺技では鳴らさない", async ({
  page,
}) => {
  const s: GameState = { ...initial(), mode: "rush", phase: "intro", left: 5 };
  s.hold = withStory(s, { total: 4, left: 4, part: 1, move: 6, peak: 4 });
  expect(start(s, "miss", () => 0.99)).toBe(true);
  for (const reel of [0, 1, 2]) expect(stop(s, reel)).toBe(true);
  await open(page, s);
  const charges = async () =>
    (await playLog(page))
      .map(({ key }) => key)
      .filter((key) => key.startsWith("charge"));
  expect(await charges()).toEqual([]);
  for (const heard of [
    ["chargeGreen"],
    ["chargeGreen", "chargeRed"],
    ["chargeGreen", "chargeRed"],
  ]) {
    await forceNext(page, "miss");
    await turn(page);
    expect(await charges()).toEqual(heard);
  }
});
