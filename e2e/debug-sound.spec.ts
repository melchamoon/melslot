import type { Page } from "@playwright/test";
import { skyIntroMs, travelMs } from "../src/blue-collect.ts";
import { tracks } from "../src/tracks.ts";
import { parts } from "../src/zone-score.ts";
import { bonusTracks } from "../src/bonus-track.ts";
import { forceDetails, openDebug, toggleAuto } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { observeTakes, playLog, readyTakes } from "./takes.ts";
import { delayedStage, waits } from "./debug-stage.ts";
import { visibility } from "./reel-pulse.ts";
import {
  bonusUnlock,
  flowerLanding,
  judgeLanding,
  lightSpan,
} from "./reveal-times.ts";

type Loop = { span: number; bus: number; muted: boolean };
interface Monitor {
  score: () => Loop[];
  effects: { key: string; level: number; filmTime: number }[];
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
  const targets = new WeakMap<AudioParam, number>();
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
      if (key)
        demo.effects.push({
          key,
          level: outgoing(node),
          filmTime:
            document.querySelector<HTMLVideoElement>(".lcd > video")!
              .currentTime,
        });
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
  await expect
    .poll(
      async () => {
        const score = await held(page);
        return score.length === 1 ? score[0].span : -1;
      },
      { timeout: 9000 },
    )
    .toBeCloseTo(seconds, 1);
  const [active] = await held(page);
  expect(active.muted).toBe(true);
  expect(active.bus).toBeCloseTo(music / 100, 5);
}
async function preview(page: Page, clip: string) {
  await openDebug(page, "films");
  await page.click('[data-preview="' + clip + '"]');
  await expect(
    page.locator(
      `${movie}[src="./assets/${clip}.mp4"], .lcd > .challenge-preview[data-track="${clip}"]`,
    ),
  ).toBeVisible();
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
  await observeTakes(page);
  await page.addInitScript(observeMix);
  await page.addInitScript(() => {
    Math.random = () => 0.99;
  });
});

const scores = [
  ["opening", 3840 / tracks.normal[1]],
  ["finale", 3840 / tracks.finale[1]],
  ["drum", 3840 / tracks.songDrum[1]],
  ["guitar", 3840 / tracks.songGuitar[1]],
  ["duo", 3840 / tracks.songDuo[1]],
  ["stage-drum", bonusTracks.originalBonus.duration],
  ["stage-guitar", bonusTracks.originalBonus.duration],
  ["stage-duo", bonusTracks.originalBonus.duration],
] as const;
for (const [name, batch] of [
  ["本編と課題曲", scores.slice(0, 5)],
  ["演奏背景", scores.slice(5)],
] as const) {
  test(
    name + "の試写は専用曲を実音量で頭出し。停止すれば町の曲だけに戻る",
    async ({ page }) => {
      await ready(page);
      await setting(page, 45, 27);
      for (const [clip, length] of batch) {
        await preview(page, clip);
        await song(page, length, 27);
        if (clip.startsWith("stage-"))
          expect(
            await page
              .locator(movie)
              .evaluate((v: HTMLVideoElement) => v.playbackRate),
          ).toBeCloseTo(bonusTracks.originalBonus.bpm / 120, 5);
        await page.click("#endPreview");
        await song(page, 3840 / tracks.normal[1], 27);
        expect(await keys(page)).toEqual([]);
      }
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
        await preview(page, "opening");
        await stage.release();
        await song(page, 3840 / tracks.normal[1], 27);
        expect((await stage.read()).attempts).toEqual(["opening.mp4"]);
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
        expect(starts).toHaveLength(1);
        expect(starts[0].rate).toBeCloseTo(
          bonusTracks.originalBonus.bpm / 120,
          5,
        );
        expect(starts[0].offset).toBeCloseTo(
          starts[0].film / starts[0].rate,
          2,
        );
        expect(starts[0].offset).toBeLessThan(0.3);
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

test("セッションは実曲＋予告、映像でセッション柄が揃う瞬間に一度だけ昇格音。試写終了で双方を片付ける", async ({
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
  expect(effects[1].filmTime).toBeGreaterThanOrEqual(flowerLanding / 1000);
  expect(effects[1].filmTime).toBeLessThan(flowerLanding / 1000 + 0.32);
  expect(await tones(page)).toBe(before);
  await expect(page.locator(movie)).toBeHidden();
  expect((await sounds(page)).every((t) => t.stop !== undefined)).toBe(true);
  await song(page, 3840 / tracks.normal[1], 24);
});

test("開演とアンコールは実機の開演音。切替・タブ離脱・中断で前の音を止める", async ({
  page,
}) => {
  await ready(page);
  await setting(page, 32, 45);
  const before = await tones(page);
  for (const [i, id] of ["live", "encore"].entries()) {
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
  await page.click("#tab-draw");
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
  await page.evaluate(() => {
    document.querySelector<HTMLButtonElement>('[data-preview="live"]')!.click();
    for (const value of [true, false]) {
      Object.defineProperty(document, "hidden", { configurable: true, value });
      document.dispatchEvent(new Event("visibilitychange"));
    }
  });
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
test("終映で開演音を切り、貸し出しプレビューへの切替で確定音も止める", async ({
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
  await preview(page, "legend");
  await song(page, bonusTracks.driveBonus.duration, 29);
  await expect(page.locator(movie)).toHaveJSProperty("playbackRate", 1);
  await page.click("#previewCredit");
  await expect(page.locator("#creditPreviewNote")).toBeVisible();
  await expect(page.locator(movie)).toBeHidden();
  const log = await sounds(page);
  expect(log.map((t) => t.key)).toEqual(["stEntry", "sirenHigh"]);
  expect(log[1].stop).toBeDefined();
  await page.click("#cancelCreditPreview");
  await song(page, 3840 / tracks.normal[1], 29);
  expect(await sounds(page)).toEqual(log);
});
test("STの曲を手動で選ぶと、効果音ゼロの開演とアンコールの試写でも選んだ曲を使う", async ({
  page,
}) => {
  await ready(page);
  for (const [clip, mode] of [
    ["live", "rush"],
    ["encore", "upper"],
  ] as const) {
    await page.click("#menu");
    await page.fill("#fx", "0");
    await page.fill("#music", "31");
    await page.selectOption("#setlist", mode);
    await page.click("#ok");
    await preview(page, clip);
    await song(page, 3840 / tracks[mode][1], 31);
    expect(await keys(page)).toEqual([]);
    await page.click("#endPreview");
    await song(page, 3840 / tracks.normal[1], 31);
  }
});
async function twoFrames(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}

async function stopBeforeLanding(page: Page) {
  const position = (flowerLanding - 10) / 1000;
  const clip = page.locator(movie);
  await clip.evaluate((v: HTMLVideoElement, t) => {
    v.currentTime = t;
  }, position);
  await expect
    .poll(() =>
      clip.evaluate((v: HTMLVideoElement) =>
        v.paused && !v.seeking && v.readyState >= 2 ? v.currentTime : -1,
      ),
    )
    .toBeCloseTo(position, 2);
  await twoFrames(page);
}

async function delayedFrame(page: Page) {
  const clip = page.locator(movie);
  await expect(clip).toBeHidden();
  await expect(clip).toHaveJSProperty("paused", true);
  // A closed player can stop decoding altogether. Model a late media
  // notification at the landing without seeking the hidden video.
  await clip.evaluate(
    (v: HTMLVideoElement, t) => {
      Object.defineProperty(v, "currentTime", { configurable: true, value: t });
      v.dispatchEvent(new Event("timeupdate"));
    },
    (flowerLanding + 30) / 1000,
  );
  await twoFrames(page);
  await clip.evaluate((v: HTMLVideoElement) =>
    Reflect.deleteProperty(v, "currentTime"),
  );
}

test("SE 0で開演曲のみ。BGM 0・消音と復帰、タップ補正には試写を引き継がない", async ({
  page,
}) => {
  await ready(page);
  await setting(page, 0, 22);
  await preview(page, "live");
  await song(page, duration("live"), 22);
  await page.click("#endPreview");
  await page.click("#menu");
  await page.click("#startCheck");
  await expect(page.locator("#checkWarning")).toBeVisible();
  await expect(page.locator("#tapTest")).toHaveCount(0);
  await page.fill("#fx", "38");
  await page.fill("#music", "0");
  await page.click("#ok");
  expect(await keys(page)).toEqual([]);
  // With a live clock even a valid rise can occur between unmuting and
  // opening the menu on a slower browser. Cross 1.68 s only after disposal.
  await page.locator(movie).evaluate((v: HTMLVideoElement) => {
    v.addEventListener("playing", () => v.pause(), { once: true });
  });
  await preview(page, "session");
  await expect(page.locator(movie)).toHaveJSProperty("paused", true);
  await stopBeforeLanding(page);
  expect(await keys(page)).toEqual(["reveal"]);
  await page.click("#sound");
  await page.click("#sound");
  const stopped = await sounds(page);
  expect(stopped.map((t) => t.key)).toEqual(["reveal"]);
  expect(stopped[0].stop).toBeDefined();
  expect(await held(page)).toEqual([]);
  await page.click("#menu");
  await delayedFrame(page);
  expect(await sounds(page)).toEqual(stopped);
  await page.click("#startCheck");
  await expect(page.locator("#tapTest")).toBeVisible();
  const taps = await page.evaluate(() =>
    window.demo.beats.filter((b) => b === 1670 || b === 1230),
  );
  expect(taps).toEqual(
    Array.from({ length: 12 }, (_, i) => (i % 4 === 0 ? 1670 : 1230)),
  );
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
        await openDebug(page, "draw");
        await page.click("#drawScenes summary");
        const scenes = await page
          .locator("#sceneChoice option")
          .evaluateAll((nodes) => nodes.map((n) => n.getAttribute("value")!));
        expect(scenes).toHaveLength(21);
        for (const scene of scenes)
          await page.selectOption("#sceneChoice", scene);
        await page.selectOption("#sceneChoice", "judge-blue");
        await page.click("#reserveScene");
      } else {
        await forceDetails(page, "judge", {
          kind: "blue",
          outcome: "miss",
        });
      }
      expect(await playLog(page)).toEqual([]);
      if (route === "auto") {
        await openDebug(page, "run");
        await page.selectOption("#autoPause", "never");
        await toggleAuto(page);
        await page.clock.runFor(900);
        await expect(page.locator("#suspense")).toBeVisible();
        await toggleAuto(page);
      } else {
        await spin(page);
        await finish(page);
      }
      // LIVE JUDGE stops strike with the session accent in place of reelStop.
      const events = async () =>
        (await keys(page)).filter(
          (k) => !["reelStop", "session", "bell"].includes(k),
        );
      expect(await events()).toEqual([]);
      await page.keyboard.press("Space");
      expect(await events()).toEqual(["jackpot"]);
      await page.clock.runFor(bonusUnlock);
      await finish(page);
      await spin(page);
      await finish(page);
      expect(await events()).toEqual(["jackpot", "rise"]);
      await page.keyboard.press("Space");
      expect(await events()).toEqual(["jackpot", "rise", "mechanism"]);
      await page.clock.runFor(judgeLanding.blue - 1);
      expect(await events()).toEqual(["jackpot", "rise", "mechanism"]);
      await page.clock.runFor(1);
      await expect(page.locator(".frame[data-seven=blue]")).toHaveCount(1);
      expect((await keys(page)).slice(-3)).toEqual([
        "mechanism",
        "reelStop",
        "jackpotHit",
      ]);
      await page.clock.runFor(lightSpan);
      await spin(page);
      expect(await events()).toEqual([
        "jackpot",
        "rise",
        "mechanism",
        "jackpotHit",
      ]);
      await finish(page);
      await page.clock.runFor(route === "scene" ? skyIntroMs : travelMs);
      await expect(page.locator(".judge-value")).toHaveText(
        route === "scene" ? "50" : "300",
      );
      expect(await events()).toEqual([
        "jackpot",
        "rise",
        "mechanism",
        "jackpotHit",
        ...(route === "scene"
          ? ["overlayIntroAHalf", "overlayResultSmallA"]
          : ["hotCut"]),
      ]);
    },
  );
}
