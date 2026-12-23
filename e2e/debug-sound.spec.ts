import type { Page } from "@playwright/test";
import { songTracks, tracks } from "../src/tracks.ts";
import { parts } from "../src/zone-score.ts";
import { bonusTracks } from "../src/bonus-track.ts";
import { forceDetails, openDebug, pressScene, toggleAuto } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { diagnose } from "./diagnostics.ts";
import { stageReady } from "./sky-stage.ts";
import { observeTakes, playLog, readyTakes, strikeLog } from "./takes.ts";
import { delayedStage, waits } from "./debug-stage.ts";
import { visibility } from "./visibility.ts";
import { bonusUnlock, judgeLanding, lightSpan } from "./reveal-times.ts";

type Loop = { span: number; bus: number; muted: boolean };
interface Monitor {
  score: () => Loop[];
  effects: { key: string; level: number; ended: boolean }[];
  tones: number;
  beats: number[];
}
declare global {
  interface Window {
    demo: Monitor;
  }
}
// Check actual loop endpoints and the gain sent to the mix, above the
// fixture's muted destination. A stopped loop no longer owns the scene.
function observeMix() {
  const paths = new WeakMap<AudioNode, AudioNode>();
  // WebKit drops an AudioParam wrapper the page does not hold, and the next
  // `gain` read returns a fresh object. Hold each param so its target stays.
  const targets = new Map<AudioParam, number>();
  const loops = new Set<AudioBufferSourceNode>();
  const outgoing = (node: AudioNode) => {
    const parent = paths.get(node);
    const bus = parent && paths.get(parent);
    return bus instanceof GainNode
      ? (targets.get(bus.gain) ?? bus.gain.value)
      : -1;
  };
  const demo: Monitor = (window.demo = {
    effects: [],
    tones: 0,
    beats: [],
    score: () =>
      Array.from(loops, (node) => {
        const zero = node.context.destination;
        return {
          muted: zero instanceof GainNode && zero.gain.value === 0,
          span: node.loopEnd,
          bus: outgoing(node),
        };
      }),
  });
  // observeTakes also wraps sources. Patch the actual subclass methods so
  // either init script can be installed first without losing the first link.
  for (const nodes of [AudioBufferSourceNode.prototype, GainNode.prototype]) {
    nodes.connect = new Proxy(Reflect.get(nodes, "connect"), {
      apply(fn, node: AudioNode, args: [AudioNode]) {
        if (args[0] instanceof AudioNode) paths.set(node, args[0]);
        return Reflect.apply(fn, node, args);
      },
    });
  }
  const params = AudioParam.prototype;
  params.setTargetAtTime = new Proxy(Reflect.get(params, "setTargetAtTime"), {
    apply(fn, node: AudioParam, args: [number, number, number]) {
      targets.set(node, args[0]);
      return Reflect.apply(fn, node, args);
    },
  });
  const sources = AudioBufferSourceNode.prototype;
  sources.start = new Proxy(Reflect.get(sources, "start"), {
    apply(fn, node: AudioBufferSourceNode, args: number[]) {
      if (node.loop) loops.add(node);
      const key = window.takes.name(node.buffer);
      if (key) {
        const effect = {
          key,
          level: outgoing(node),
          ended: false,
        };
        demo.effects.push(effect);
        node.addEventListener("ended", () => (effect.ended = true), {
          once: true,
        });
      }
      return Reflect.apply(fn, node, args);
    },
  });
  sources.stop = new Proxy(Reflect.get(sources, "stop"), {
    apply(fn, node: AudioBufferSourceNode, args: number[]) {
      loops.delete(node);
      return Reflect.apply(fn, node, args);
    },
  });
  const tones = OscillatorNode.prototype;
  tones.start = new Proxy(Reflect.get(tones, "start"), {
    apply(fn, node: OscillatorNode, args: number[]) {
      if (node.context instanceof AudioContext) {
        demo.tones++;
        demo.beats.push(node.frequency.value);
      }
      return Reflect.apply(fn, node, args);
    },
  });
}

const movie = ".lcd > video";
const held = (page: Page) => page.evaluate(() => window.demo.score());
const tones = (page: Page) => page.evaluate(() => window.demo.tones);
const sounds = async (page: Page) =>
  (await playLog(page)).filter((t) => t.key !== "dialogue");
const keys = async (page: Page) => (await sounds(page)).map((t) => t.key);
const duration = (part: keyof typeof parts) =>
  (parts[part].beats * 60) / parts[part].bpm;
async function song(page: Page, seconds: number, music = 36) {
  try {
    await expect
      .poll(
        async () => {
          const score = await held(page);
          return score.length === 1 ? score[0].span : -1;
        },
        { timeout: 9000 },
      )
      .toBeCloseTo(seconds, 1);
  } catch (error) {
    // Tell a film that never reached its first frame from a score that
    // was dropped while the film kept playing.
    const state = await page
      .evaluate((selector) => {
        const film = document.querySelector<HTMLVideoElement>(selector);
        return {
          loops: window.demo.score().map((loop) => loop.span),
          film: film && {
            src: film.getAttribute("src"),
            hidden: film.hidden,
            waitingFrame: film.hasAttribute("data-waiting-frame"),
            readyState: film.readyState,
            paused: film.paused,
            currentTime: film.currentTime,
          },
        };
      }, movie)
      .catch(() => null);
    if (error instanceof Error)
      error.message += "\n再生中のループと映像: " + JSON.stringify(state);
    throw error;
  }
  const [active] = await held(page);
  expect(active.muted).toBe(true);
  expect(active.bus).toBeCloseTo(music / 100, 5);
}
async function preview(page: Page, clip: string) {
  await openDebug(page, "films");
  await page.click('[data-preview="' + clip + '"]');
  await expect(
    page.locator(
      clip === "session" || clip === "high-session" || clip === "wa-session"
        ? "#awardArt:not([data-primed])"
        : `${movie}[src="./assets/${clip}.mp4"], .lcd > .challenge-preview[data-track="${clip}"]`,
    ),
  ).toBeVisible({ timeout: 9500 });
}
async function setting(page: Page, fx: number, music: number) {
  await page.click("#menu");
  await page.fill("#fx", String(fx));
  await page.fill("#music", String(music));
  await page.click("#ok");
}
async function ready(page: Page) {
  await page.goto("/");
  await readyTakes(page);
}
test.use({ viewport: { width: 1280, height: 820 } });
test.beforeEach(async ({ page }) => {
  diagnose("score", (target) => target.evaluate(() => window.demo.score()));
  await observeTakes(page);
  await page.addInitScript(observeMix);
  await page.addInitScript(() => {
    Math.random = () => 0.99;
  });
});

const scores = [
  ["finale", 155.2],
  ["drum", 3840 / tracks.songDrum[1]],
  ["guitar", 3840 / tracks.songGuitar[1]],
  ["duo", 3840 / tracks.songDuo[1]],
  ["stage-drum", bonusTracks.originalBonus.duration],
  ["stage-guitar", bonusTracks.originalBonus.duration],
  ["stage-duo", bonusTracks.originalBonus.duration],
] as const;
for (const [clip, length] of scores) {
  test(
    clip + "の試写は専用曲を実音量で頭出し。停止すれば町の曲だけに戻る",
    async ({ page }) => {
      await ready(page);
      await setting(page, 45, 27);
      if (Object.hasOwn(songTracks, clip)) {
        // The challenge card ends on a JS timer. Keep it open while the
        // actual Web Audio decoder runs and until this test clicks Stop.
        const now = Date.now();
        await page.clock.install({ time: now });
        await page.clock.pauseAt(now + 60_000);
      }
      await preview(page, clip);
      await song(page, length, 27);
      if (clip.startsWith("stage-"))
        expect(
          await page
            .locator(movie)
            .evaluate((v: HTMLVideoElement) => v.playbackRate),
        ).toBeCloseTo(bonusTracks.originalBonus.bpm / 120, 5);
      const stop = page.locator("#endPreview");
      await expect(stop).toBeEnabled();
      await stop.click();
      await song(page, 3840 / tracks.normal[1], 27);
      const entrance = { drum: ["drumEntry"], duo: ["duoEntry"] };
      expect(await keys(page)).toEqual(
        clip === "drum" || clip === "duo" ? entrance[clip] : [],
      );
    },
  );
}

for (const path of waits) {
  test(
    "演奏背景の音源が遅い場合は" +
      path +
      "。最初のフレームと155 BPMの曲を取り違えない",
    async ({ page }) => {
      const stage = await delayedStage(page, path);
      await ready(page);
      await setting(page, 45, 27);
      const film = page.locator(movie);
      await preview(page, "stage-drum");
      await expect.poll(stage.requests).toBe(1);
      await visibility(page, true);
      await visibility(page, false);
      await page.clock.fastForward(4000);
      await expect(film).toHaveAttribute("aria-busy", "true");
      await expect(film).toHaveJSProperty("paused", true);
      await expect(film).toHaveJSProperty("currentTime", 0);
      expect((await stage.read()).attempts).toEqual([]);
      expect(await held(page)).toEqual([]);
      if (stage.switching) {
        await stage.beforeSwitch();
        await preview(page, "finale");
        await stage.release();
        await song(page, 155.2, 27);
        expect((await stage.read()).attempts).toEqual(["finale.mp4"]);
      } else if (path === "時限で映像のみ") {
        await page.clock.fastForward(2000);
        await expect(film).not.toHaveAttribute("data-waiting-frame", "");
        await expect(film).toHaveJSProperty("paused", false);
        await stage.release();
        expect((await stage.read()).attempts).toEqual(["stage-drum.mp4"]);
      } else {
        await stage.release();
        await song(page, bonusTracks.originalBonus.duration, 27);
        const { starts, attempts } = await stage.read();
        expect(attempts).toEqual(["stage-drum.mp4"]);
        expect(starts.length).toBeGreaterThan(0);
        expect(starts[0].offset).toBeLessThan(0.3);
        // After buffering, playing can fire again and re-align the score.
        for (const { offset, film: position, rate } of starts) {
          expect(rate).toBeCloseTo(bonusTracks.originalBonus.bpm / 120, 5);
          expect(offset).toBeCloseTo(position / rate, 2);
        }
      }
      if (path !== "曲を待つ") expect((await stage.read()).starts).toEqual([]);
      await expect(film).not.toHaveAttribute("aria-busy", "true");
      expect(stage.requests()).toBe(1);
    },
  );
}

test("演奏背景は音量0・全体消音で曲のロードを待たず、曲が欠けても映像は再生", async ({
  page,
}) => {
  let requests = 0;
  await page.route(/\.encore(?:[?#]|$)/, async (route) => {
    requests++;
    await route.abort();
  });
  await ready(page);
  await setting(page, 38, 0);
  for (const [i, clip] of [
    "stage-drum",
    "stage-guitar",
    "stage-duo",
  ].entries()) {
    if (i === 1) {
      await setting(page, 38, 25);
      await page.click("#sound");
    }
    if (i === 2) await page.click("#sound");
    await preview(page, clip);
    const film = page.locator(movie);
    await expect(film).not.toHaveAttribute("data-waiting-frame", "");
    await expect(film).toHaveJSProperty("paused", false);
    expect(await held(page)).toEqual([]);
    expect(requests).toBe(i === 2 ? 1 : 0);
    await page.click("#endPreview");
  }
});

test("セッションは実曲＋予告、導光板に同期して一度だけ昇格音。試写終了で双方を片付ける", async ({
  page,
}) => {
  await ready(page);
  await setting(page, 43, 24);
  const before = await tones(page);
  await preview(page, "session");
  await song(page, duration("session"), 24);
  await expect.poll(() => keys(page)).toEqual(["reveal", "rise"]);
  const effects = await page.evaluate(() =>
    window.demo.effects.filter((e) => e.key !== "dialogue"),
  );
  for (const effect of effects) expect(effect.level).toBeCloseTo(0.43, 5);
  expect(await tones(page)).toBe(before);
  await page.click("#endPreview");
  await expect(page.locator("#awardArt")).toBeHidden();
  // The longer guide-to-card preview can naturally finish the reverse sound
  // before closing. Any still-playing sound must be explicitly stopped.
  const retired = await page.evaluate(() =>
    window.demo.effects.filter((e) => e.key !== "dialogue"),
  );
  const stopped = await sounds(page);
  expect(retired).toHaveLength(stopped.length);
  for (const [i, effect] of retired.entries())
    expect(effect.ended || stopped[i].stop !== undefined, effect.key).toBe(
      true,
    );
  await song(page, 3840 / tracks.normal[1], 24);
});

test("ライブ開幕は実機の開演音。再生し直し・タブ離脱・中断で前の音を止める", async ({
  page,
}) => {
  await ready(page);
  await setting(page, 32, 45);
  const before = await tones(page);
  for (const [i, id] of ["live", "live"].entries()) {
    await preview(page, id);
    const log = await sounds(page);
    expect(log).toHaveLength(i + 1);
    expect(log.at(-1)?.key).toBe("stEntry");
    expect(log.at(-1)?.stop).toBeUndefined();
    for (const old of log.slice(0, -1)) expect(old.stop).toBeDefined();
    expect(await held(page)).toEqual([]);
    expect(await tones(page)).toBe(before);
  }
  await page.click("#tab-run");
  await expect(page.locator(movie)).toBeHidden();
  expect((await sounds(page)).at(-1)?.stop).toBeDefined();
  await preview(page, "live");
  const clip = page.locator(movie);
  const progress = () => clip.evaluate((v: HTMLVideoElement) => v.currentTime);
  await expect.poll(progress).toBeGreaterThan(0.04);
  await visibility(page, true);
  await expect(clip).toHaveJSProperty("paused", true);
  await expect(clip).toBeVisible();
  const pausedAt = await progress();
  expect((await sounds(page)).at(-1)?.stop).toBeDefined();
  await visibility(page, false);
  await expect(clip).toHaveJSProperty("paused", false);
  await expect.poll(progress).toBeGreaterThan(pausedAt);
  await expect(clip).toBeVisible();
  await page.click("#tab-role");
  await expect(page.locator(movie)).toBeHidden();
  expect(await keys(page)).toEqual(["stEntry", "stEntry", "stEntry"]);
  await song(page, 3840 / tracks.normal[1], 45);
});

test("最初のフレームを待つ間に画面を離れて戻っても、古い再生の取り消しで映像を閉じない", async ({
  page,
}) => {
  await ready(page);
  await openDebug(page, "films");
  // Make the first play() cancellation settle after the resume request,
  // independently of decoder speed and CDP/WebKit scheduling.
  await visibility(page, [true, false], '[data-preview="live"]');
  const clip = page.locator(movie);
  await expect(clip).toHaveAttribute("src", "./assets/live.mp4");
  await expect
    .poll(() => clip.evaluate((v: HTMLVideoElement) => v.currentTime))
    .toBeGreaterThan(0.04);
  await expect(clip).toBeVisible();
  await expect(clip).toHaveJSProperty("paused", false);
  const log = await sounds(page);
  expect(log.map((t) => t.key)).toEqual(["stEntry"]);
  expect(log[0].stop).toBeDefined();
  await page.click("#endPreview");
  await expect(clip).toBeHidden();
});
test("終映で開演音を切り、貸し出しプレビューへの切替で再生し直した開演音も止める", async ({
  page,
}) => {
  await ready(page);
  await setting(page, 37, 29);
  await preview(page, "live");
  await expect
    .poll(() =>
      page.locator(movie).evaluate((v: HTMLVideoElement) => v.currentTime),
    )
    .toBeGreaterThan(0.04);
  // A natural 'ended' takes the same disposal path as the stop button.
  await page.locator(movie).evaluate((v: HTMLVideoElement) => {
    v.currentTime = v.duration - 0.1;
  });
  await expect(page.locator(movie)).toBeHidden();
  expect((await sounds(page))[0].stop).toBeDefined();
  await song(page, 3840 / tracks.normal[1], 29);
  await preview(page, "live");
  await expect.poll(() => keys(page)).toEqual(["stEntry", "stEntry"]);
  await expect(page.locator(movie)).toHaveJSProperty("playbackRate", 1);
  await openDebug(page, "run");
  await page.click("#previewCredit");
  await expect(page.locator("#creditPreviewNote")).toBeVisible();
  await expect(page.locator(movie)).toBeHidden();
  const log = await sounds(page);
  expect(log.map((t) => t.key)).toEqual(["stEntry", "stEntry"]);
  expect(log[1].stop).toBeDefined();
  await page.click("#cancelCreditPreview");
  await song(page, 3840 / tracks.normal[1], 29);
  expect(await sounds(page)).toEqual(log);
});
test("SE 0で開演曲のみ。BGM 0・消音と復帰には試写を引き継がない", async ({
  page,
}) => {
  await ready(page);
  await setting(page, 0, 22);
  await preview(page, "live");
  await song(page, duration("live"), 22);
  await page.click("#endPreview");
  await page.click("#menu");
  await page.fill("#fx", "38");
  await page.fill("#music", "0");
  await page.click("#ok");
  expect(await keys(page)).toEqual([]);
  // Cancel during the guide, then advance past the scheduled landing.
  const now = Date.now();
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  await openDebug(page, "films");
  await page.click('[data-preview="session"]');
  await page.clock.runFor(1000);
  expect(await keys(page)).toEqual(["reveal"]);
  await page.click("#sound");
  await page.click("#sound");
  await page.click("#menu");
  const stopped = await sounds(page);
  expect(stopped.map((t) => t.key)).toEqual(["reveal"]);
  expect(stopped[0].stop).toBeDefined();
  expect(await held(page)).toEqual([]);
  await page.clock.runFor(5000);
  expect(await sounds(page)).toEqual(stopped);
});

const spin = async (page: Page) => {
  await page.keyboard.press("Space");
  await expect(page.locator(".spinning")).toHaveCount(3);
};
const finish = async (page: Page) => {
  for (const key of "312") await page.keyboard.press(key);
  await expect(page.locator(".spinning")).toHaveCount(0);
};

for (const route of ["scene", "manual", "auto"] as const) {
  test(
    route +
      "から実際に予約。ボーナス音・昇格・青逆回転・着地を演出プレビューの確定音と分ける",
    async ({ page }) => {
      const epoch = Date.UTC(2026, 0, 1);
      await page.clock.install({ time: epoch });
      await page.clock.pauseAt(epoch + 60000);
      await ready(page);
      if (route === "scene") {
        // The menu goes straight to the question before the award.
        await pressScene(page, "judge-blue");
        await expect(page.locator("#suspense")).toBeVisible();
      } else {
        await forceDetails(page, "judge", { kind: "blue" });
      }
      expect(await playLog(page)).toEqual([]);
      if (route === "auto") {
        await openDebug(page, "run");
        await page.selectOption("#autoPause", "never");
        await toggleAuto(page);
        await page.clock.runFor(900);
        await expect(page.locator("#suspense")).toBeVisible();
        await toggleAuto(page);
      } else if (route === "manual") {
        await spin(page);
        await finish(page);
      }
      // LIVE JUDGE stops strike with cues of their own in place of reelStop.
      const events = async () =>
        (await keys(page)).filter(
          (k) => !/^(?:reelStop|bet|judgeStop[123]|question)$/.test(k),
        );
      expect(await events()).toEqual([]);
      // The question sounds on a third stop in play, not in the menu's jump.
      expect((await keys(page)).includes("question")).toBe(route !== "scene");
      await page.keyboard.press("Space");
      expect(await events()).toEqual(["jackpot"]);
      await page.clock.runFor(bonusUnlock);
      await finish(page);
      await spin(page);
      await finish(page);
      expect(await events()).toEqual(["jackpot", "judgeStart"]);
      await page.keyboard.press("Space");
      expect(await events()).toEqual(["jackpot", "judgeStart", "mechanism"]);
      await page.clock.runFor(judgeLanding.blue - 1);
      expect(await events()).toEqual(["jackpot", "judgeStart", "mechanism"]);
      await page.clock.runFor(1);
      await expect(page.locator(".frame[data-seven=blue]")).toHaveCount(1);
      expect((await keys(page)).slice(-3)).toEqual([
        "mechanism",
        "reelStop",
        "jackpotHit",
      ]);
      await page.clock.runFor(lightSpan);
      await stageReady(page);
      expect(await strikeLog(page)).toEqual([]);
      await spin(page);
      await expect(page.locator("#skyView")).toBeVisible();
      // The stage opens and answers every stop with strikes of its own.
      const before = await keys(page);
      let struck = (await strikeLog(page)).length;
      expect(struck).toBeGreaterThan(0);
      for (const key of "312") {
        await page.keyboard.press(key);
        const strikes = await strikeLog(page);
        expect(strikes.length).toBeGreaterThan(struck);
        struck = strikes.length;
      }
      await page.clock.runFor(4000);
      expect(await keys(page)).toEqual(before);
      expect(await events()).toEqual([
        "jackpot",
        "judgeStart",
        "mechanism",
        "jackpotHit",
      ]);
    },
  );
}
