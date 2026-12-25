import { addSaveInitScript } from "./save-script.ts";
import type { Page } from "@playwright/test";
import { expectedGain, observeTakes, playLog } from "./takes.ts";
import {
  initial,
  start as beginGame,
  stop as land,
} from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import { tracks } from "../src/tracks.ts";
import { titleTime } from "./entry-title.ts";
import { entryTitle, flowerUnlock } from "./reveal-times.ts";
import { forceDetails, forceNext } from "./debug.ts";
import { enterBonus } from "./bonus-entry.ts";
import { test, expect } from "./fixtures.ts";

type Hit = {
  frames: number;
  at: number;
  offset: number;
  loop: number;
  gain?: number;
};
type Log = {
  silent: boolean;
  entries: Hit[];
  loops: Hit[];
  stopped: number[];
};
declare global {
  interface Window {
    performanceLog: Log;
  }
}

function listen() {
  Math.random = () => 0.98;
  const log: Log = {
    silent: true,
    entries: [],
    loops: [],
    stopped: [],
  };
  window.performanceLog = log;
  const outputs = new WeakMap<AudioBufferSourceNode, GainNode>();
  const sources = AudioBufferSourceNode.prototype;
  sources.connect = new Proxy(Reflect.get(sources, "connect"), {
    apply(fn, src: AudioBufferSourceNode, args: [AudioNode]) {
      if (args[0] instanceof GainNode) outputs.set(src, args[0]);
      return Reflect.apply(fn, src, args);
    },
  });
  sources.start = new Proxy(Reflect.get(sources, "start"), {
    apply(fn, src: AudioBufferSourceNode, args: number[]) {
      const b = src.buffer;
      if (b && (src.loop || window.takes.name(b) === "stEntry")) {
        const out = src.context.destination;
        log.silent &&= out instanceof GainNode && out.gain.value === 0;
        const scheduled = Math.max(0, (args[0] ?? 0) - src.context.currentTime);
        (src.loop ? log.loops : log.entries).push({
          frames: b.length,
          loop: src.loopEnd,
          offset: args[1] ?? 0,
          gain: outputs.get(src)?.gain.value,
          at: performance.now() + scheduled * 1000,
        });
      }
      return Reflect.apply(fn, src, args);
    },
  });
  sources.stop = new Proxy(Reflect.get(sources, "stop"), {
    apply(fn, src: AudioBufferSourceNode, args: number[]) {
      if (src.loop && src.buffer) log.stopped.push(src.buffer.length);
      return Reflect.apply(fn, src, args);
    },
  });
}

// The opening and the DUAL DRIVE siren both contain 308700 stereo frames.
async function readyEntry(page: Page) {
  await expect
    .poll(() => page.evaluate(() => window.takes.decoded.stEntry))
    .toEqual({
      seconds: 7,
      channels: 2,
      rate: 44100,
    });
}
const read = (page: Page) => page.evaluate(() => window.performanceLog);
const lever = (page: Page) => page.click("#lowerPanel");
const live = 2716750;
const startAt = 5250;
async function stop(page: Page, order = "123") {
  for (const key of order) await page.keyboard.press(key);
}
// Exercise the cabinet buttons on the transition into the encore. The
// remaining scenarios keep the keyboard path, including fast 1–2–3.
async function stopButtons(page: Page, order = "123") {
  for (const key of order) {
    const button = page.locator(".stops button").nth(Number(key) - 1);
    await button.click();
    await expect(button).toBeDisabled();
    await expect(page.locator(".reel.spinning")).toHaveCount(3 - Number(key));
  }
}
async function prepare(
  page: Page,
  phase: "intro" | "main" | "st" | "upper" = "main",
  options: {
    sound?: boolean;
    fx?: number;
    music?: number;
    state?: GameState;
  } = {},
) {
  const now = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  await observeTakes(page);
  await page.addInitScript(listen);
  const save = {
    s: options.state ?? {
      ...initial(),
      ...(phase === "upper"
        ? {}
        : {
            mode: "rush",
            phase: phase === "intro" ? "intro" : "main",
            left: phase === "intro" ? 20 : phase === "st" ? 1 : 50,
            games: 150,
            at: 1,
          }),
    },
    sound: options.sound ?? true,
    levels: { music: options.music ?? 36, fx: options.fx ?? 65 },
  };
  await addSaveInitScript(
    page,
    (v) => {
      if (!localStorage.getItem("melslot.v3"))
        window.testSave.setItem("melslot.v3", JSON.stringify(v));
    },
    save,
  );
  await page.goto("/");
  // The opening is not even fetched while nobody can hear it.
  if (save.sound && save.levels.fx) await readyEntry(page);
}

async function heard(page: Page, entries: number, loops: number) {
  const history = await read(page);
  expect(history.silent).toBe(true);
  expect(history.entries).toHaveLength(entries);
  expect(history.loops).toHaveLength(loops);
  return history;
}
async function playing(page: Page, count: number) {
  await expect
    .poll(async () => (await read(page)).loops.length, { timeout: 9000 })
    .toBe(count);
  return (await read(page)).loops[count - 1];
}
// The reels wait for the entry card. held is the time the card used.
let held = 0;
async function entry(page: Page) {
  const lifted = await page.evaluate(() => performance.now());
  await lever(page);
  held = await titleTime(page);
  if (held) {
    await expect(page.locator(".spinning")).toHaveCount(0);
    await page.clock.runFor(held);
    await expect(page.locator("#encoreStart")).toHaveCount(0);
  }
  await expect(page.locator(".spinning")).toHaveCount(3);
  const { entries } = await read(page);
  expect(entries).toHaveLength(1);
  expect(entries[0]).toMatchObject({ at: lifted, frames: 308700, offset: 0 });
  expect(entries[0].gain).toBeCloseTo(expectedGain("stEntry"), 5);
  return lifted;
}

for (const [phase, games] of [
  ["intro", 20],
  ["main", 50],
  ["st", 10],
] as const) {
  test(
    phase +
      "の開演音を優先し、次のゲーム中でも最初のレバーから5250msでST曲頭へ",
    async ({ page }) => {
      await prepare(page, phase);
      const stopReels = phase === "st" ? stopButtons : stop;
      const prior = phase === "st" ? 1 : 0;
      if (prior) {
        await lever(page);
        const former = await playing(page, 1);
        expect(former.frames).toBe(live);
        await stopReels(page);
        await heard(page, 0, 1);
      }
      const start = await entry(page);
      await expect(page.locator("#count")).toHaveText("残り " + games + " G");
      if (prior) {
        const { stopped, loops } = await heard(page, 1, 1);
        expect(stopped).toEqual([loops[0].frames]);
      }
      const [spin, rest] = [800, 1300];
      await page.clock.runFor(spin);
      await stopReels(page, "1");
      await page.click("#menu");
      await page.clock.runFor(350);
      await page.click("#ok");
      await stopReels(page, "23");
      await page.clock.runFor(rest);
      await lever(page);
      await expect(page.locator("#count")).toHaveText(
        "残り " + (games - 1) + " G",
      );
      await page.clock.runFor(startAt - spin - 350 - rest - held - 1);
      await heard(page, 1, prior);
      await page.clock.runFor(1);
      const bgm = await playing(page, prior + 1);
      const frames = phase === "st" ? 951372 : live;
      expect(bgm).toMatchObject({
        frames,
        at: start + startAt,
        offset: 0,
        loop: frames / 44100,
      });
      await stopReels(page);
      await page.clock.runFor(5500);
      await heard(page, 1, prior + 1);
    },
  );
}

for (const reload of [false, true])
  test(
    (reload ? "復元後" : "通常進行") +
      "の和楽器成功告知を精算し、50Gの開演レバーで通常STと同じ突入音と曲を流す",
    async ({ page }) => {
      await prepare(page, "upper");
      await forceDetails(page, "extra", {
        result: "now",
        role: "miss",
        game: "4",
      });
      await lever(page);
      const former = await playing(page, 1);
      expect(former.frames).toBe(1638814);
      await stop(page);
      await expect(page.locator("#suspense")).toBeHidden();
      await heard(page, 0, 1);

      await lever(page);
      await expect(page.locator(".light-guide")).toBeVisible();
      await page.clock.runFor(4630);
      expect((await heard(page, 0, 1)).stopped).toEqual([former.frames]);
      expect(
        (await playLog(page)).filter((t) => t.key === "jackpot"),
      ).toHaveLength(1);
      await expect(page.locator('#awardArt[data-kind="upper"]')).toBeVisible();
      await expect(page.locator("#encoreStart")).toHaveCount(0);
      await expect(page.locator("#awardArt small")).toHaveText(
        "セッション成功",
      );
      await expect(page.locator("#count")).toHaveText("残り 50 G");
      await stop(page);
      await heard(page, 0, 1);
      await expect(page.locator("#count")).toHaveText("残り 50 G");

      const notices = () =>
        playLog(page).then((log) => log.filter(({ key }) => key === "jackpot"));
      expect(await notices()).toHaveLength(1);
      expect((await notices())[0].stop).toBeUndefined();
      if (reload) {
        await page.reload();
        await readyEntry(page);
        await heard(page, 0, 0);
        expect(await notices()).toEqual([]);
      }
      const previous = reload ? 0 : 1;
      const start = await entry(page);
      expect(held).toBe(entryTitle.upper);
      if (!reload) expect((await notices())[0].stop).toBe(start);
      await expect(page.locator("#count")).toHaveText("残り 50 G");
      await stop(page);
      await expect(page.locator("#count")).toHaveText("残り 49 G");
      await page.clock.runFor(startAt - held - 1);
      await heard(page, 1, previous);
      await page.clock.runFor(1);
      expect(await playing(page, previous + 1)).toMatchObject({
        frames: live,
        at: start + startAt,
        offset: 0,
      });
    },
  );

test("開演中のストーリー発展とメニュー開閉は開始時刻を動かさず、ST曲を頭から流す", async ({
  page,
}) => {
  await prepare(page);
  await forceNext(page, "strong");
  const t = await entry(page);
  await stop(page);
  const beforeStory = 300;
  await page.clock.runFor(beforeStory);
  await page.click("#menu");
  await page.click("#ok");
  await lever(page);
  await expect(page.locator(".frame[data-chance]")).toHaveCount(1);
  // After the entry title, the song starts while the story still unfolds.
  const songAt = startAt - beforeStory - held;
  await page.clock.runFor(songAt - 1);
  await heard(page, 1, 0);
  await page.clock.runFor(1);
  const song = await playing(page, 1);
  expect(song.at).toBe(t + startAt);
  expect(song.offset).toBe(0);
  expect(song.loop).toBeCloseTo(live / 44100, 3);
  await page.clock.runFor(flowerUnlock - songAt);
  await expect(page.locator(".lcd")).toHaveAttribute("data-st-level", "1");
  expect(await playing(page, 2)).toMatchObject({
    frames: 1032585,
    offset: 0,
  });
  expect((await playing(page, 2)).loop).toBeCloseTo(1032585 / 44100, 3);
  await page.clock.runFor(5500);
  await heard(page, 1, 2);
});

test("SEゼロでは待機せず、開演レバーでBGMを開始する", async ({ page }) => {
  await prepare(page, "intro", { fx: 0 });
  const t = await page.evaluate(() => performance.now());
  await lever(page);
  expect(await playing(page, 1)).toMatchObject({
    frames: live,
    at: t,
    offset: 0,
  });
  await page.clock.runFor(6000);
  await heard(page, 0, 1);
});

test("BGMゼロから音楽だけを戻すと、最初の開演音が終わる頃まで待つ", async ({
  page,
}) => {
  await prepare(page, "main", { music: 0 });
  const t = await entry(page);
  const back = Math.max(1700, held);
  await page.clock.runFor(back - held);
  await page.click("#menu");
  await page.fill("#music", "30");
  await page.click("#ok");
  await page.clock.runFor(startAt - back - 1);
  await heard(page, 1, 0);
  await page.clock.runFor(1);
  expect(await playing(page, 1)).toMatchObject({
    frames: live,
    at: t + startAt,
    offset: 0,
  });
});

test("途中で消音したら待機も解除し、復帰直後と途中復元で開演音を繰り返さない", async ({
  page,
}) => {
  await prepare(page);
  const t = await entry(page);
  await page.clock.runFor(200);
  await page.click("#sound");
  await page.clock.runFor(1100);
  await heard(page, 1, 0);
  await page.click("#sound");
  expect(await playing(page, 1)).toMatchObject({
    frames: live,
    at: t + held + 1300,
    offset: 0,
  });
  await page.clock.runFor(6000);
  await heard(page, 1, 1);
  await page.reload();
  await readyEntry(page);
  await stop(page, "1");
  const resumed = await playing(page, 1);
  expect(resumed.frames).toBe(live);
  await page.clock.runFor(6000);
  await heard(page, 0, 1);
});

test("開演中に別のボーナス告知へ移ったら予約中のST曲を流さない", async ({
  page,
}) => {
  await prepare(page);
  // Reserving a draw reloads the save, which ends the wait for the ST song.
  // Do it before the lever that starts the wait.
  await forceNext(page, "judge");
  await entry(page);
  await stop(page);
  await expect(page.locator("#suspense")).toBeVisible();
  await lever(page);
  await expect(page.locator(".frame[data-jackpot]")).toHaveCount(1);
  await page.clock.runFor(7500);
  await expect(page.locator("#awardArt[data-confirmed]")).toBeVisible();
  // The confirmed card starts a song of its own as soon as it is decoded:
  // sixteen bars, unlike the longer ST song. Nothing else may have started.
  const intro = await playing(page, 1);
  expect(intro.loop).toBeCloseTo((64 * 60) / tracks.judgeIntro[1], 3);
  await heard(page, 1, 1);
});

test("消音のまま開演した場合は、音を戻した時点でST曲だけを流す", async ({
  page,
}) => {
  await prepare(page, "intro", { sound: false });
  await lever(page);
  await page.clock.runFor(450);
  await heard(page, 0, 0);
  const t = await page.evaluate(() => performance.now());
  await page.click("#sound");
  expect(await playing(page, 1)).toMatchObject({
    frames: live,
    at: t,
    offset: 0,
  });
  await page.clock.runFor(6000);
  await heard(page, 0, 1);
});

test("前半STの残り35Gに戻るW終了時。BET・復元後のレバーで鳴り、開演の見出しの後にリールを止められる", async ({
  page,
}) => {
  const s: GameState = { ...initial(), mode: "rush", phase: "main", left: 36 };
  enterBonus(s, "double");
  for (let i = 0; i < 14; i++) {
    expect(beginGame(s, "bell", () => 0.98)).toBe(true);
    for (const reel of s.spin!.nav ?? [0, 1, 2])
      expect(land(s, reel)).toBe(true);
  }
  expect(s.bonusResult?.kind).toBe("double");
  expect(s.left).toBe(35);
  await prepare(page, "main", { state: s });
  await expect(page.locator("#bonusResult")).toBeHidden();
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "bet",
  );
  await page.keyboard.press("b");
  await expect(page.locator("#bonusResult")).toBeVisible();
  await heard(page, 0, 0);
  await page.reload();
  await readyEntry(page);
  await expect(page.locator("#bonusResult")).toBeVisible();
  await heard(page, 0, 0);
  const t = await entry(page);
  expect(held).toBe(entryTitle.live);
  await expect(page.locator("#bonusResult")).toBeHidden();
  await expect(page.locator(".lcd > video")).toBeHidden();
  await stop(page, "1");
  await expect(page.locator(".spinning")).toHaveCount(2);
  await stop(page, "23");
  await expect(page.locator(".spinning")).toHaveCount(0);
  await page.clock.runFor(startAt - held - 1);
  await heard(page, 1, 0);
  await page.clock.runFor(1);
  expect(await playing(page, 1)).toMatchObject({
    frames: live,
    at: t + startAt,
    offset: 0,
  });
  await page.clock.runFor(1000);
  await heard(page, 1, 1);
  await page.keyboard.press("b");
  await lever(page);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await heard(page, 1, 1);
});
