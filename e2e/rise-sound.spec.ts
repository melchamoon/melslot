import type { Page } from "@playwright/test";
import { initial, start, stop } from "../src/engine/game.ts";
import { forceNext, forceDetails } from "./debug.ts";
import { expect, test } from "./fixtures.ts";

type Cue = "reveal" | "rise" | "jackpot" | "session";
interface Strike {
  cue: Cue;
  level?: number;
  when: number;
  offset: number;
  stage?: string;
  tone?: string;
  flowers: number;
}
declare global {
  interface Window {
    accents: { ready: Cue[]; hits: Strike[]; silent: boolean };
  }
}

// The four-second stereo WAV would also match a loose duration check for
// Jingle #22. Follow the decoded buffers to their own gains on the SE bus.
function intercept() {
  const names: Record<number, Cue> = {
    833954: "reveal",
    705644: "rise",
    1764044: "jackpot",
    26428: "session",
  };
  const record: Window["accents"] = (window.accents = {
    ready: [] as Cue[],
    hits: [] as Strike[],
    silent: true,
  });
  const clips = new WeakMap<AudioBuffer, Cue>();
  const decoder = OfflineAudioContext.prototype;
  decoder.decodeAudioData = new Proxy(Reflect.get(decoder, "decodeAudioData"), {
    apply(fn, ctx: OfflineAudioContext, args: [ArrayBuffer]) {
      const name = names[args[0].byteLength];
      const decoded: Promise<AudioBuffer> = Reflect.apply(fn, ctx, args);
      if (!name) return decoded;
      return decoded.then((sample) => {
        if (name === "rise" || name === "jackpot") {
          const length = name === "rise" ? 4 : 10;
          if (sample.numberOfChannels !== 2 || sample.duration !== length)
            throw Error("Invalid stereo cue " + name);
        }
        clips.set(sample, name);
        record.ready.push(name);
        return sample;
      });
    },
  });
  const bus = new WeakMap<AudioBufferSourceNode, GainNode>();
  const source = AudioBufferSourceNode.prototype;
  source.connect = new Proxy(Reflect.get(source, "connect"), {
    apply(fn, node: AudioBufferSourceNode, args: [AudioNode]) {
      if (args[0] instanceof GainNode) bus.set(node, args[0]);
      return Reflect.apply(fn, node, args);
    },
  });
  source.start = new Proxy(Reflect.get(source, "start"), {
    apply(fn, node: AudioBufferSourceNode, args: number[]) {
      const cue = node.buffer && clips.get(node.buffer);
      if (cue) {
        const output = node.context.destination;
        record.silent &&= output instanceof GainNode && output.gain.value === 0;
        const frame = document.querySelector<HTMLElement>(".frame")!;
        const delay = Math.max(0, (args[0] ?? 0) - node.context.currentTime);
        record.hits.push({
          cue,
          level: bus.get(node)?.gain.value,
          when: performance.now() + delay * 1000,
          offset: args[1] ?? 0,
          stage: frame.dataset.reveal,
          tone: frame.dataset.glow,
          flowers: frame.querySelectorAll(
            '.reel .cell:nth-child(2).hit-lit[data-symbol="7"]',
          ).length,
        });
      }
      return Reflect.apply(fn, node, args);
    },
  });
}

const read = (page: Page) => page.evaluate(() => window.accents);
async function ready(page: Page) {
  await expect
    .poll(async () => (await read(page)).ready.sort())
    .toEqual(["jackpot", "reveal", "rise", "session"]);
}
async function sounds(page: Page, ...expected: Cue[]) {
  const { hits, silent } = await read(page);
  expect(silent).toBe(true);
  expect(hits.map((v) => v.cue)).toEqual(expected);
  return hits;
}
async function prepare(
  page: Page,
  flag: "cz" | "hold" | "judge" | "",
  mode: "all" | "major" | "off" = "all",
  reduced = false,
  state = initial(),
) {
  const now = Date.UTC(2026, 1, 1);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60_000);
  await page.emulateMedia({
    reducedMotion: reduced ? "reduce" : "no-preference",
  });
  state.moviesMode = mode;
  if (flag) {
    expect(start(state, flag, () => 0.94)).toBe(true);
    for (const i of [0, 1, 2]) expect(stop(state, i)).toBe(true);
  }
  await page.addInitScript(intercept);
  await page.addInitScript((s) => {
    Math.random = () => 0.94;
    if (!localStorage.getItem("melslot.v1"))
      localStorage.setItem(
        "melslot.v1",
        JSON.stringify({ s, sound: true, levels: {} }),
      );
  }, state);
  await page.goto("/");
  await ready(page);
  await sounds(page);
}

async function pull(page: Page) {
  const timestamp = await page.evaluate(() => performance.now());
  await page.click("#lowerPanel");
  return timestamp;
}
async function finish(page: Page) {
  for (const key of "213") await page.keyboard.press(key);
}

for (const [flag, tone, mode] of [
  ["cz", "cyan", "all"],
  ["hold", "silver", "major"],
] as const) {
  test(
    tone + "の逆回転で始動音、3本の花が止まった瞬間の昇格音、STの青を分ける",
    async ({ page }) => {
      await prepare(page, flag, mode);
      const now = await pull(page);
      await page.clock.runFor(999);
      await expect(page.locator(".frame")).toHaveAttribute(
        "data-reveal",
        "align",
      );
      const [wind] = await sounds(page, "reveal");
      expect(wind.when).toBe(now);
      await page.clock.runFor(1);
      const [, hit] = await sounds(page, "reveal", "rise");
      expect(hit).toMatchObject({
        when: now + 1000,
        stage: "session",
        tone,
        flowers: 3,
        offset: 0,
      });
      expect(hit.level).toBeCloseTo(0.12, 5);
      await page.keyboard.press("Space");
      await page.clock.runFor(2629);
      await sounds(page, "reveal", "rise");
      await page.clock.runFor(1);
      await expect(page.locator(".spinning")).toHaveCount(3);
      if (flag === "hold") {
        await expect(page.locator(".lcd")).toHaveAttribute(
          "data-st-level",
          "1",
        );
        const [, , blue] = await sounds(page, "reveal", "rise", "session");
        expect(blue.when).toBe(now + 3630);
      } else await sounds(page, "reveal", "rise");
      await page.reload();
      await ready(page);
      await expect(page.locator(".spinning")).toHaveCount(3);
      await sounds(page);
    },
  );
}

for (const [kind, roll, landing] of [
  ["bonus", 0.94, 1300],
  ["double", 0.4, 1650],
  ["blue", 0.01, 3250],
] as const) {
  test(
    "虹は始動時の大当りのみ。次のLIVE JUDGEで昇格音が鳴り、7揃いでは再発音しない " +
      kind,
    async ({ page }) => {
      await prepare(page, "judge");
      const now = await pull(page);
      const [sound] = await sounds(page, "jackpot");
      expect(sound.when).toBe(now);
      expect(sound.offset).toBe(0);
      expect(sound.level).toBeCloseTo(0.14, 5);
      const frame = page.locator(".frame");
      await page.clock.runFor(1999);
      await expect(frame).toHaveAttribute("data-reveal", "align");
      await page.clock.runFor(1);
      await expect(frame).toHaveAttribute("data-glow", "rainbow");
      await expect(frame.locator('.hit-lit[data-symbol="7"]')).toHaveCount(3);
      await sounds(page, "jackpot");
      await page.clock.runFor(2630);
      await finish(page);
      await sounds(page, "jackpot");
      const entered = await pull(page);
      const [, hit] = await sounds(page, "jackpot", "rise");
      expect(hit).toMatchObject({ when: entered, offset: 0, flowers: 0 });
      expect(hit.level).toBeCloseTo(0.12, 5);
      await expect(page.locator("#judgeView")).toHaveAttribute(
        "data-step",
        "live",
      );
      await expect(page.locator(".spinning")).toHaveCount(3);
      await finish(page);
      await expect(page.locator("#judgeView")).toHaveAttribute(
        "data-step",
        "ready",
      );
      await sounds(page, "jackpot", "rise");
      await page.evaluate((value) => {
        Math.random = () => value;
      }, roll);
      await pull(page);
      await sounds(page, "jackpot", "rise", "reveal");
      await page.clock.runFor(landing);
      await expect(frame).toHaveAttribute("data-reveal", "seven");
      await expect(frame).toHaveAttribute("data-seven", kind);
      await sounds(page, "jackpot", "rise", "reveal");
    },
  );
}

test("演出オフ・動き軽減でもLIVE JUDGE開始で1度。停止前の再読込では追いかけない", async ({
  page,
}) => {
  await prepare(page, "judge", "off", true);
  await pull(page);
  await finish(page);
  await sounds(page, "jackpot");
  await pull(page);
  await sounds(page, "jackpot", "rise");
  await page.reload();
  await ready(page);
  await expect(page.locator("#judgeView")).toHaveAttribute("data-step", "live");
  await expect(page.locator(".spinning")).toHaveCount(3);
  await finish(page);
  await pull(page);
  await expect(page.locator(".frame")).toHaveAttribute("data-seven", "bonus");
  await sounds(page);
});

for (const mute of ["sound", "fx"] as const) {
  test(
    "LIVE JUDGE開始時に消音。その場で音を戻しても昇格音は鳴らない " + mute,
    async ({ page }) => {
      await prepare(page, "judge", "off");
      await pull(page);
      await finish(page);
      await sounds(page, "jackpot");
      async function toggle(enabled: boolean) {
        if (mute === "sound") await page.click("#sound");
        else {
          await page.click("#menu");
          await page.fill("#fx", enabled ? "65" : "0");
          await page.click("#ok");
        }
      }
      await toggle(false);
      await pull(page);
      await expect(page.locator("#judgeView")).toHaveAttribute(
        "data-step",
        "live",
      );
      await expect(page.locator(".spinning")).toHaveCount(3);
      await toggle(true);
      await finish(page);
      await expect(page.locator("#judgeView")).toHaveAttribute(
        "data-step",
        "ready",
      );
      await sounds(page, "jackpot");
    },
  );
}

test("着地後の非表示・復帰と再読み込みで昇格音を繰り返さない", async ({
  page,
}) => {
  await prepare(page, "cz");
  await pull(page);
  await page.clock.runFor(1000);
  await sounds(page, "reveal", "rise");
  for (const hidden of [true, false]) {
    await page.evaluate((value) => {
      Object.defineProperty(document, "hidden", { value, configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
    await page.clock.runFor(hidden ? 5000 : 500);
    await expect(page.locator(".frame")).toHaveAttribute(
      "data-reveal",
      "session",
    );
    await sounds(page, "reveal", "rise");
  }
  await page.reload();
  await ready(page);
  await page.clock.runFor(4000);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await sounds(page);
});

test("通常の強セッション目は実入賞音だけ。演出オフと動き抑制で花を省く場合も昇格なし", async ({
  page,
}) => {
  await prepare(page, "");
  await forceNext(page, "strong");
  await pull(page);
  await finish(page);
  await sounds(page, "session");
  await page.click("#menu");
  await page.selectOption("#moviesMode", "off");
  await page.click("#ok");
  await forceNext(page, "cz");
  await pull(page);
  await finish(page);
  await pull(page);
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await sounds(page, "session");
});

test("動きの軽減時はSTの上昇だけ鳴り、予告と花の昇格は鳴らさない", async ({
  page,
}) => {
  await prepare(page, "hold", "all", true);
  await pull(page);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await sounds(page, "session");
});

test("逆回転中に消音しても、着地後に音を戻した際の後追い再生はない", async ({
  page,
}) => {
  await prepare(page, "cz");
  await pull(page);
  await page.clock.runFor(700);
  await page.click("#sound");
  await page.clock.runFor(300);
  await expect(page.locator(".frame")).toHaveAttribute("data-glow", "cyan");
  await page.click("#sound");
  await page.clock.runFor(2630);
  await sounds(page, "reveal");
});

test("SEゼロでも銀の花は揃い、音量を戻しても昇格と青の音は後から鳴らない", async ({
  page,
}) => {
  await prepare(page, "hold");
  await page.click("#menu");
  await page.fill("#fx", "0");
  await page.click("#ok");
  await pull(page);
  await page.clock.runFor(1000);
  await expect(page.locator(".frame")).toHaveAttribute("data-glow", "silver");
  await page.clock.runFor(2630);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await sounds(page);
  await page.click("#menu");
  await page.fill("#fx", "65");
  await page.click("#ok");
  await page.clock.runFor(500);
  await sounds(page);
});

test("回転中に動きの軽減へ変更しても、花の着地音だけを抑え残り時間は保つ", async ({
  page,
}) => {
  await prepare(page, "cz");
  await pull(page);
  await page.clock.runFor(700);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator(".light-guide")).toHaveCount(0);
  await page.clock.runFor(300);
  await expect(page.locator(".frame")).toHaveAttribute(
    "data-reveal",
    "session",
  );
  await page.clock.runFor(2629);
  await expect(page.locator(".spinning")).toHaveCount(0);
  await page.clock.runFor(1);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await sounds(page, "reveal");
});

for (const [phase, roll] of [
  ["intro", 0.008],
  ["main", 0.014],
  ["st", 0.00001],
] as const) {
  test(
    phase + "のV確定は第3停止に1度。次の花揃いとは別の昇格音",
    async ({ page }) => {
      const state = initial();
      state.mode = "rush";
      state.phase = phase;
      state.games = 80;
      state.at = 1;
      state.left = 4;
      state.track = phase === "main" ? "guitar" : "drum";
      expect(start(state, "", () => roll)).toBe(true);
      await prepare(page, "", "all", false, state);
      const medal = page.locator("#stStory[data-step=v] .st-v");
      for (const key of "21") await page.keyboard.press(key);
      await expect(medal).toHaveCount(0);
      await sounds(page);
      const end = await page.evaluate(() => performance.now());
      await page.keyboard.press("3");
      await expect(medal).toHaveText("V確定");
      const [event] = await sounds(page, "rise");
      expect(event).toMatchObject({ when: end, offset: 0 });
      expect(event.level).toBeCloseTo(0.12, 5);
      await page.click("#menu");
      await page.click("#ok");
      await sounds(page, "rise");
      await page.reload();
      await ready(page);
      await expect(medal).toBeVisible();
      await sounds(page);
      await pull(page);
      await page.clock.runFor(999);
      await sounds(page, "reveal");
      await page.clock.runFor(1);
      const [, flowers] = await sounds(page, "reveal", "rise");
      expect(flowers).toMatchObject({
        stage: "session",
        tone: "silver",
        flowers: 3,
      });
    },
  );
}

test("ST失敗中の次回V確定は強セッション目の入賞音と同時。復帰時は静か", async ({
  page,
}) => {
  await prepare(page, "", "off");
  await forceDetails(page, "hold", {
    phase: "st",
    hold: "",
    story: "count",
    holdTotal: "2",
    holdLeft: "1",
  });
  for (let i = 0; i < 2; i++) {
    await pull(page);
    await finish(page);
  }
  await forceNext(page, "strong");
  await pull(page);
  const seal = page.locator("#failure .next-v");
  for (const key of "13") await page.keyboard.press(key);
  await expect(seal).toHaveCount(0);
  await sounds(page);
  await page.keyboard.press("2");
  await expect(seal).toHaveText("次回 V確定");
  const [role, medal] = await sounds(page, "session", "rise");
  expect(medal.when).toBe(role.when);
  await page.reload();
  await ready(page);
  await expect(seal).toBeVisible();
  await sounds(page);
});

for (const muted of [false, true]) {
  test(
    "デバッグのV確定" +
      (muted ? "を消音し、解除後も重ねない" : "で1回だけ発音"),
    async ({ page }) => {
      await prepare(page, "", "off");
      await forceDetails(page, "hold", {
        phase: "intro",
        hold: "judge",
        story: "unison",
        holdV: "on",
      });
      if (muted) await page.click("#sound");
      await pull(page);
      await finish(page);
      await expect(page.locator("#stStory[data-step=v] .st-v")).toBeVisible();
      if (muted) {
        await page.click("#sound");
        await sounds(page);
      } else await sounds(page, "rise");
    },
  );
}
