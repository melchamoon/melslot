import { followOrder } from "./aim-reel.ts";
import { observeTakes, playLog, readyTakes } from "./takes.ts";
import { basicCues } from "../src/sample-bank.ts";
import { expectChimes, observeChimes, readyChimes } from "./chimes.ts";
import type { Page } from "@playwright/test";
import { initial, start, stop } from "../src/engine/game.ts";
import { openLive } from "../src/engine/results.ts";
import type { GameState } from "../src/engine/types.ts";
import { enterBonus } from "./bonus-entry.ts";
import { forceNext } from "./debug.ts";
import { expect, test } from "./fixtures.ts";

interface Snapshot {
  starts: string[];
  tones: number[];
  reelStops: number;
  active: string[];
  ended: number[];
  muted: boolean;
  peak: number;
  prepared: number;
  liveStarts: number;
}
declare global {
  interface Window {
    bonusMix: (windowSize?: number) => Snapshot;
  }
}

// Inspect the master waveform before the fixture's zero gain. This covers
// already scheduled notes as well as a late BGM fetch or a caption sound.
function listen() {
  Math.random = () => 0.98;
  const starts: string[] = [];
  const tones: number[] = [];
  let reelStops = 0;
  const pitch = new WeakMap<AudioParam, number>();
  const params = AudioParam.prototype;
  params.setValueAtTime = new Proxy(Reflect.get(params, "setValueAtTime"), {
    apply(fn, param: AudioParam, args: [number, number]) {
      pitch.set(param, args[0]);
      return Reflect.apply(fn, param, args);
    },
  });
  const active = new Set<string>();
  const ended: number[] = [];
  let muted = true;
  let meter: AnalyserNode | undefined;
  let waveform = new Float32Array(2048);
  // The AT loop is cropped from a padded decode. Count the finished buffers
  // without retaining PCM, and check that the same one starts after the lever.
  const live = new WeakSet<AudioBuffer>();
  let prepared = 0,
    liveStarts = 0;
  const offline = OfflineAudioContext.prototype;
  offline.createBuffer = new Proxy(Reflect.get(offline, "createBuffer"), {
    apply(fn, context, args: Parameters<typeof offline.createBuffer>) {
      const buffer = Reflect.apply(fn, context, args);
      if (
        buffer instanceof AudioBuffer &&
        buffer.length === 2716750 &&
        buffer.sampleRate === 44100
      ) {
        prepared++;
        live.add(buffer);
      }
      return buffer;
    },
  });
  const shaper = WaveShaperNode.prototype;
  shaper.connect = new Proxy(Reflect.get(shaper, "connect"), {
    apply(fn, node: WaveShaperNode, args: AudioNode[]) {
      const output = node.context.destination;
      if (output === args[0]) {
        muted &&= output instanceof GainNode && output.gain.value === 0;
        meter = node.context.createAnalyser();
        meter.fftSize = waveform.length;
        Reflect.apply(fn, node, [meter]);
        return meter.connect(output);
      }
      return Reflect.apply(fn, node, args);
    },
  });
  for (const proto of [
    AudioBufferSourceNode.prototype,
    OscillatorNode.prototype,
  ]) {
    proto.start = new Proxy(Reflect.get(proto, "start"), {
      apply(fn, node: AudioBufferSourceNode | OscillatorNode, args: number[]) {
        const duration =
          node instanceof AudioBufferSourceNode
            ? (node.buffer?.duration ?? 0)
            : 0;
        if (
          duration === 2 &&
          node instanceof AudioBufferSourceNode &&
          node.buffer?.numberOfChannels === 2 &&
          !node.loop
        )
          reelStops++;
        const name =
          duration === 10 &&
          node instanceof AudioBufferSourceNode &&
          window.takes.name(node.buffer) === "jackpot"
            ? "jackpot"
            : Math.abs(duration - 4.465) < 0.07
              ? "retired"
              : duration !== 4 && Math.abs(duration - 3.97) < 0.07
                ? "result"
                : node instanceof AudioBufferSourceNode && node.loop
                  ? "bgm"
                  : "fx";
        if (
          node instanceof AudioBufferSourceNode &&
          node.buffer &&
          live.has(node.buffer)
        )
          liveStarts++;
        if (node instanceof OscillatorNode)
          tones.push(pitch.get(node.frequency) ?? 0);
        starts.push(name);
        if (name === "jackpot" || name === "result") {
          active.add(name);
          const at = node.context.currentTime;
          node.addEventListener("ended", () => {
            active.delete(name);
            ended.push(node.context.currentTime - at);
          });
        }
        return Reflect.apply(fn, node, args);
      },
    });
  }
  window.bonusMix = (windowSize) => {
    if (windowSize && meter) {
      meter.fftSize = windowSize;
      waveform = new Float32Array(windowSize);
    }
    meter?.getFloatTimeDomainData(waveform);
    const peak = waveform.reduce(
      (v, sample) => Math.max(v, Math.abs(sample)),
      0,
    );
    return {
      starts,
      tones,
      reelStops,
      active: [...active],
      ended,
      peak,
      muted,
      prepared,
      liveStarts,
    };
  };
}

const read = (page: Page) => page.evaluate(() => window.bonusMix());
async function stops(page: Page) {
  for (const key of "123") await page.keyboard.press(key);
}
async function bellOrder(page: Page): Promise<number[]> {
  const order: number[] | undefined = await page.evaluate(
    () => JSON.parse(window.testSave.getItem("melslot.v3")!).s.spin.nav,
  );
  return order ?? [0, 1, 2];
}
// The song that leads up to LIVE JUDGE follows the confirmed card.
async function intro(page: Page, before: string[]) {
  await expect
    .poll(async () => (await read(page)).starts.slice(before.length))
    .toContain("bgm");
  return (await read(page)).starts;
}
async function volume(page: Page, levels: { music?: string; fx?: string }) {
  await page.click("#menu");
  for (const [id, value] of Object.entries(levels))
    await page.fill("#" + id, value);
  await page.click("#ok");
}
// The LIVE JUDGE win, then the lever that opens its confirmed card.
// Returns the sources started before it, such as the song of the draw.
async function draw(page: Page, next = "bell") {
  await forceNext(page, "judge");
  await page.click("#lowerPanel");
  await stops(page);
  await expect(page.locator("#suspense")).toBeVisible();
  expect((await read(page)).starts).not.toContain("jackpot");
  await forceNext(page, next);
  const { starts } = await read(page);
  await page.click("#lowerPanel");
  await expect(page.locator("#awardArt[data-confirmed]")).toBeVisible();
  await expect(page.locator(".spinning")).toHaveCount(3, { timeout: 10000 });
  return starts;
}
// The last paid game of a seven won during the prologue, which returns to a
// full 50G set. The next lever is drawn as `next`.
async function ending(page: Page, next = "bell") {
  const s: GameState = {
    ...initial(),
    mode: "rush",
    phase: "intro",
    left: 20,
    track: "drum",
  };
  enterBonus(s, "bonus");
  // A decided seven keeps its full amount until its first paid game.
  expect(start(s, "common", () => 0.98)).toBe(true);
  for (const i of [0, 1, 2]) expect(stop(s, i)).toBe(true);
  s.left = 1;
  // Keep the sound settings chosen so far. Replace only the game.
  const audible = await page.evaluate((state) => {
    const saved = JSON.parse(window.testSave.getItem("melslot.v3") ?? "{}");
    const save = { levels: {}, sound: true, ...saved, s: state };
    window.testSave.setItem("melslot.v3", JSON.stringify(save));
    return save.sound && save.levels.fx !== 0;
  }, s);
  await page.reload();
  await readyTakes(page, audible ? undefined : basicCues);
  await forceNext(page, next);
  await page.click("#lowerPanel");
  await expect(page.locator(".spinning")).toHaveCount(3);
}
async function jingle(page: Page, kind: "jackpot" | "result") {
  await expect.poll(async () => (await read(page)).active).toEqual([kind]);
  await expect.poll(async () => (await read(page)).peak).toBeGreaterThan(0.001);
  const snapshot = await read(page);
  expect(snapshot.muted).toBe(true);
  expect(snapshot.starts).not.toContain("retired");
  expect(snapshot.starts.filter((type) => type === kind)).toHaveLength(1);
  expect((await playLog(page)).filter(({ key }) => key === kind)).toHaveLength(
    1,
  );
  return snapshot.starts;
}
async function quiet(page: Page, starts: string[]) {
  await expect
    .poll(async () => (await read(page)).active, { timeout: 13000 })
    .toEqual([]);
  await expect.poll(async () => (await read(page)).peak).toBeLessThan(0.00001);
  expect((await read(page)).starts).toEqual(starts);
}
test.beforeEach(async ({ page }) => {
  await observeTakes(page);
  await page.addInitScript(observeChimes);
  await page.addInitScript(listen);
  await page.goto("/");
  await readyTakes(page);
  await page.click("#menu");
  await page.click("#ok");
});

async function onlyEffects(page: Page, previous: string[]) {
  const { starts } = await read(page);
  const added = starts.slice(previous.length);
  expect(added.length).toBeGreaterThan(0);
  expect(added.every((type) => type === "fx")).toBe(true);
  return starts;
}

test("確定中もリール停止と入賞は鳴り、開演前の曲はLIVE JUDGEのレバーで止まって7が揃うまで無音", async ({
  page,
}) => {
  const before = await draw(page, "common");
  await jingle(page, "jackpot");
  const started = await intro(page, before);
  expect(
    started.slice(before.length).filter((type) => type === "bgm"),
  ).toHaveLength(1);
  const order = await bellOrder(page);
  await page.keyboard.press(String(order[0] + 1));
  const during = await onlyEffects(page, started);
  expect((await read(page)).active).toEqual(["jackpot"]);
  expect((await read(page)).reelStops).toBe(4);
  // The song would cover the single strikes that are measured below.
  await volume(page, { music: "0", fx: "80" });
  // Moving the effects slider plays a snare preview, without restarting music.
  const preview = await onlyEffects(page, during);
  expect((await read(page)).tones.at(-1)).toBe(240);
  // Keep a rolling window of ~680 ms at 48 kHz, enough for the bell
  // attack even if the 500 ms medal animation outlasts a polling interval.
  await page.evaluate(() => window.bonusMix(32768));
  await quiet(page, preview);
  expect((await read(page)).ended[0]).toBeGreaterThan(9.8);
  const audible = () =>
    expect
      .poll(async () => (await read(page)).peak, {
        intervals: [16, 32, 64, 100],
      })
      .toBeGreaterThan(0.001);
  await page.keyboard.press(String(order[1] + 1));
  const second = await onlyEffects(page, preview);
  await audible();
  // The second stop must have cleared the whole window before the third.
  await quiet(page, second);
  const beforeBell = (await read(page)).tones;
  await readyChimes(page);
  await expectChimes(page);
  await page.keyboard.press(String(order[2] + 1));
  await audible();
  const paid = await onlyEffects(page, second);
  await expectChimes(page, "bell");
  expect((await read(page)).tones).toEqual(beforeBell);
  expect((await read(page)).reelStops).toBe(6);
  await expect(page.locator("#pay")).toHaveText("15");
  const panel = page.locator("#lowerPanel");
  await expect(panel).toHaveAttribute("data-action", "open");
  // LIVE JUDGE takes no medals, so there is nothing to bet.
  await page.keyboard.press("b");
  expect((await playLog(page)).at(-1)?.key).not.toBe("bet");
  expect((await read(page)).starts).toEqual(paid);
  // The song ran on under the zero volume.
  await volume(page, { music: "60" });
  await audible();
  expect((await read(page)).starts).toEqual(paid);
  await judgeInSilence(page, paid);
});
// The lever to LIVE JUDGE cuts the song off with its own strike. Only the
// landed sevens start the bonus song.
async function judgeInSilence(page: Page, before: string[]) {
  const view = page.locator("#judgeView");
  await page.click("#lowerPanel");
  await expect(view).toHaveAttribute("data-step", "ready");
  expect((await playLog(page)).at(-1)?.key).toBe("judgeStart");
  await expect.poll(async () => (await read(page)).active).toEqual([]);
  await expect
    .poll(async () => (await read(page)).peak, { timeout: 13000 })
    .toBeLessThan(0.00001);
  expect((await read(page)).starts.slice(before.length)).not.toContain("bgm");
  await page.click("#lowerPanel");
  await expect(view).toHaveAttribute("data-step", "align");
  expect((await read(page)).starts.slice(before.length)).not.toContain("bgm");
  await expect(view).toHaveAttribute("data-step", "seven");
  await expect
    .poll(async () => (await read(page)).starts.slice(before.length), {
      timeout: 9000,
    })
    .toContain("bgm");
}
// A full 50G return starts the entry jingle before the prepared ST loop.
async function startSet(page: Page) {
  const epoch = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: epoch });
  await page.clock.pauseAt(epoch + 60000);
  await page.click("#lowerPanel");
  await page.clock.runFor(5249);
  expect((await read(page)).liveStarts).toBe(0);
  await page.clock.runFor(1);
}
test("終了のMAX BETで#22を再生し、鳴り終わっても設定や復元で再開しない", async ({
  page,
}) => {
  await ending(page);
  await readyChimes(page);
  await followOrder(page);
  await expect(page.locator("#pay")).toHaveText("15");
  await expectChimes(page, "orderBell");
  expect((await read(page)).starts).not.toContain("result");
  await page.click("#lowerPanel");
  const started = await jingle(page, "result");
  await expectChimes(page, "orderBell");
  expect((await read(page)).reelStops).toBe(3);
  expect(
    started.filter((type) => type === "jackpot" || type === "result"),
  ).toEqual(["result"]);
  await quiet(page, started);
  expect((await read(page)).ended.at(-1)).toBeGreaterThan(3.8);
  expect(await read(page)).toMatchObject({ prepared: 1, liveStarts: 0 });
  await page.reload();
  await page.click("#menu");
  await page.fill("#music", "100");
  await page.click("#ok");
  await quiet(page, []);
  await expectChimes(page);
  await startSet(page);
  await expect.poll(async () => (await read(page)).starts).toContain("bgm");
});
for (const story of [undefined, "answer"] as const) {
  test(
    "RUSH終演のMAX BETで#22を一度だけ再生し、再読込では鳴り直さない" +
      (story ? "・ST失敗画面" : ""),
    async ({ page }) => {
      const s: GameState = { ...initial(), mode: "rush", phase: "st", left: 1 };
      openLive(s);
      if (story) {
        s.hold = { left: 1, total: 2, part: 0, peak: 1, move: 2, story };
        expect(start(s, "miss", () => 0.98)).toBe(true);
        for (const i of [0, 1, 2]) stop(s, i);
        expect(s.verdict).toMatchObject({ kind: "hold", won: false, story });
      }
      expect(start(s, "miss", () => 0.98)).toBe(true);
      stop(s, 0);
      stop(s, 1);
      await page.evaluate((state) => {
        window.testSave.setItem(
          "melslot.v3",
          JSON.stringify({ s: state, levels: {}, sound: true }),
        );
      }, s);
      await page.reload();
      await readyTakes(page);
      const recap = page.locator("#recap");
      const failure = page.locator("#failure");
      if (story) await expect(failure).toHaveText("チャレンジ失敗");
      await page.keyboard.press("3");
      await expect(recap).toBeHidden();
      if (story) await expect(failure).toHaveText("チャレンジ失敗");
      expect((await read(page)).starts).not.toContain("result");

      await page.click("#lowerPanel");
      await expect(recap).toBeVisible();
      await expect(failure).toHaveCount(0);
      const started = await jingle(page, "result");
      await quiet(page, started);

      await page.reload();
      await expect(recap).toBeVisible();
      await page.click("#menu");
      await page.click("#ok");
      await quiet(page, []);
    },
  );
}
test("効果音ゼロで大当り音を中断。確定画面の再読込後は新たな停止音だけ鳴る", async ({
  page,
}) => {
  // A miss isolates the stop samples from regular payout notes.
  await volume(page, { music: "0" });
  await draw(page, "miss");
  const started = await jingle(page, "jackpot");
  await page.click("#menu");
  await page.fill("#fx", "0");
  await quiet(page, started);
  await page.fill("#fx", "100");
  await page.click("#ok");
  await quiet(page, await onlyEffects(page, started));
  await page.reload();
  await quiet(page, []);
  // Don't wait for the sound bank before accepting the first tap. During a
  // cold decode the stop sample starts from its own readiness callback.
  for (const [i, key] of Array.from("123").entries()) {
    await page.keyboard.press(key);
    await expect
      .poll(async () => (await read(page)).reelStops, {
        intervals: [10, 20, 40, 80],
      })
      .toBe(i + 1);
    expect((await read(page)).starts).toEqual(Array(i + 1).fill("fx"));
  }
});
test("終了ジングルの途中で有効なレバーを引くと残響を切って遊技に戻る", async ({
  page,
}) => {
  await ending(page);
  await stops(page);
  await page.click("#lowerPanel");
  await jingle(page, "result");
  await startSet(page);
  await expect.poll(async () => (await read(page)).active).toEqual([]);
  expect((await read(page)).ended.at(-1)).toBeLessThan(3.8);
  await expect.poll(async () => (await read(page)).starts.at(-1)).toBe("bgm");
});
for (const mode of ["ミュート", "効果音ゼロ"]) {
  test(
    mode + "で確定・終了してもジングルを予約せず、再有効化しても無音",
    async ({ page }) => {
      const silence = async (on: boolean) => {
        if (mode === "ミュート") await page.click("#sound");
        else {
          await page.click("#menu");
          await page.fill("#fx", on ? "0" : "100");
          await page.click("#ok");
        }
      };
      // The LIVE JUDGE confirmation, then the last paid game of a bonus.
      // The confirmed lever is a miss, so no payout runs past the check.
      // The result screen holds back every effect, as before.
      await volume(page, { music: "0" });
      for (const enter of [draw, ending]) {
        if (enter === ending) await volume(page, { music: "60" });
        await silence(true);
        await enter(page, enter === draw ? "miss" : "bell");
        // Muting effects leaves the last game's music enabled. Wait for
        // its decode before taking the baseline for the silent result.
        if (enter === ending && mode === "効果音ゼロ")
          await expect
            .poll(async () => (await read(page)).starts)
            .toContain("bgm");
        const starts = (await read(page)).starts;
        await stops(page);
        if (enter === ending) {
          await page.click("#lowerPanel");
          await expect(page.locator("#bonusResult")).toBeVisible();
        }
        expect((await read(page)).reelStops).toBe(0);
        await silence(false);
        if (enter === ending) await quiet(page, starts);
        else {
          // Turning the sound back on gives its own short UI tones. Nothing
          // held back on the confirmed card may follow them.
          await expect
            .poll(async () => (await read(page)).active, { timeout: 13000 })
            .toEqual([]);
          const later = (await read(page)).starts.slice(starts.length);
          expect(later.filter((name) => name !== "fx")).toEqual([]);
        }
        expect(starts).not.toContain("jackpot");
        expect(starts).not.toContain("result");
      }
    },
  );
}

test("同じ確定画面を別タブの保存で置き換えたら、先の大当り音を終了して無音で復元", async ({
  page,
}) => {
  await volume(page, { music: "0" });
  await draw(page);
  const started = await jingle(page, "jackpot");
  const interrupted = await page.evaluate(() => {
    const take = window.takes.played.find(({ key }) => key === "jackpot");
    const before = take?.stop;
    window.dispatchEvent(new StorageEvent("storage", { key: "melslot.v3" }));
    return before === undefined && take?.stop !== undefined;
  });
  expect(interrupted).toBe(true);
  await quiet(page, started);
  await expect(page.locator("#awardArt[data-confirmed]")).toBeVisible();
  await stops(page);
  await onlyEffects(page, started);
});

test("大当り音の最中もリプレイの音は共存し、LIVE JUDGEを経て7が揃うとBGMに戻る", async ({
  page,
}) => {
  const before = await draw(page, "replay");
  await jingle(page, "jackpot");
  const started = await intro(page, before);
  await stops(page);
  const replay = await page.evaluate(
    () => JSON.parse(window.testSave.getItem("melslot.v3")!).s.replay,
  );
  expect(replay).toBe(true);
  await onlyEffects(page, started);
  expect((await read(page)).tones.slice(-4)).toEqual([1295, 1739, 2217, 4438]);
  await judgeInSilence(page, started);
});

test("終了画面はBGMゼロではAT曲を準備せず、音量を戻すと次レバーで一度だけ開始", async ({
  page,
}) => {
  let songs = 0;
  page.on("request", (request) => {
    if (/\.encore(?:[?#]|$)/.test(request.url())) songs++;
  });
  await ending(page);
  await page.click("#menu");
  await page.fill("#music", "0");
  await page.click("#ok");
  await stops(page);
  await page.click("#lowerPanel");
  const started = await jingle(page, "result");
  await quiet(page, started);
  expect((await read(page)).prepared).toBe(0);
  await page.click("#menu");
  await page.fill("#music", "50");
  await page.click("#ok");
  await expect.poll(async () => (await read(page)).prepared).toBe(1);
  await quiet(page, started);
  await startSet(page);
  await expect.poll(async () => (await read(page)).liveStarts).toBe(1);
  expect((await read(page)).prepared).toBe(1);
  expect(songs).toBe(1);
});
test("連続当選の保留中は次のATを先読みせず、レバーまでは終了ジングルのみ", async ({
  page,
}) => {
  await ending(page, "judge");
  await stops(page);
  await page.click("#lowerPanel");
  await expect(page.locator("#bonusResult")).toHaveText(/^\s*TOTAL[0-9,]+枚$/);
  const started = await jingle(page, "result");
  await quiet(page, started);
  expect((await read(page)).prepared).toBe(0);
});
