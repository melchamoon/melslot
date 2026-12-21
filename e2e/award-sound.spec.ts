import type { Page } from "@playwright/test";
import { observeTakes, playLog, readyTakes } from "./takes.ts";
import { forceDetails, forceNext, openDebug } from "./debug.ts";
import { pauseAwardClock } from "./award-controls.ts";
import { test, expect } from "./fixtures.ts";

declare global {
  interface Window {
    bonusStart: () => {
      align: number;
      landed: number;
      plates: number;
      guideAtLanding: boolean;
      covered: boolean;
      flowers: number;
      peak: number;
      old: number;
      reveal: number;
      jackpot: number[];
      alignWithJackpot: boolean;
    };
    awardFlash: () => { afterglow: boolean; release: number };
    awardNotes: () => {
      session: number;
      bonus: number;
      guide: number;
      active: number;
      muted: boolean;
    };
  }
}

// Count the twelve arpeggio notes and the sustained voices of each bend.
// The regular fixture sends their final output to a zero-gain bus.
function observeAwards() {
  const started = new WeakMap<OscillatorNode, number>();
  const active = new Set<OscillatorNode>();
  const heard = { session: 0, bonus: 0, guide: 0 };
  let muted = true;
  const timing = {
    align: 0,
    landed: 0,
    plates: 0,
    guideAtLanding: false,
    covered: false,
    flowers: 0,
    peak: 0,
    old: 0,
    reveal: 0,
    jackpot: [] as number[],
    alignWithJackpot: false,
  };
  window.bonusStart = () => timing;
  const flash = { afterglow: false, release: 0 };
  window.awardFlash = () => flash;
  let plate: Element | null = null;
  new MutationObserver(() => {
    const frame = document.querySelector(".frame[data-jackpot]");
    if (!frame) return;
    const phase = frame.getAttribute("data-reveal");
    if (!timing.align && phase === "align") {
      timing.align = performance.now();
      plate = document.querySelector(".lcd > .light-guide[data-tone=rainbow]");
    }
    if (phase === "session" && timing.landed && plate && !plate.isConnected) {
      flash.afterglow ||=
        frame.classList.contains("flash") &&
        frame.querySelectorAll(".hit-lit").length === 3 &&
        !document.querySelector(
          "#awardArt:not([hidden], [data-primed]),.spinning",
        );
    }
    if (phase === "release" && !flash.release)
      flash.release = performance.now();
    if (!timing.landed && phase === "session") {
      // Record the same frame as the landing time. A later Playwright
      // round trip may run after the three-second signal has cleared.
      timing.landed = performance.now();
      timing.plates = document.querySelectorAll(".lcd > .light-guide").length;
      timing.guideAtLanding =
        !!plate?.isConnected &&
        plate.getClientRects().length > 0 &&
        getComputedStyle(plate).visibility === "visible";
      // The card may already wait under the plate, but it must not show.
      const card = document.getElementById("awardArt");
      timing.covered =
        !!card &&
        (card.hasAttribute("hidden") ||
          getComputedStyle(card).visibility === "hidden");
      timing.flowers = frame.querySelectorAll(
        '.hit-lit[data-symbol="7"]',
      ).length;
    }
  }).observe(document, {
    subtree: true,
    childList: true,
    attributeFilter: ["data-jackpot", "data-reveal", "data-tone"],
  });
  // Locate the sharp rise of the actual stereo cue. A 5 ms first-difference
  // RMS responds to the high notes even while the bass is already loud.
  function highNote(b: AudioBuffer) {
    if (b.sampleRate !== 44100 || b.numberOfChannels !== 2) return -1;
    const channels = [b.getChannelData(0), b.getChannelData(1)];
    for (let ms = 1800; ms <= 2100; ms += 5) {
      const first = Math.round((ms * b.sampleRate) / 1000);
      const last = Math.round(((ms + 5) * b.sampleRate) / 1000);
      let energy = 0;
      for (const channel of channels)
        for (let i = first; i < last; i++)
          energy += (channel[i] - channel[i - 1]) ** 2;
      if (Math.sqrt(energy / (2 * (last - first))) > 0.3) return ms;
    }
    return -1;
  }
  const samples = AudioBufferSourceNode.prototype;
  samples.start = new Proxy(Reflect.get(samples, "start"), {
    apply(fn, node: AudioBufferSourceNode, args: number[]) {
      const seconds = node.buffer?.duration ?? 0;
      if (!node.loop && node.buffer) {
        if (Math.abs(seconds - 4.465) < 0.07) timing.old++;
        if (Math.abs(seconds - 4.726) < 0.01) timing.reveal++;
        if (seconds === 10 && window.takes.name(node.buffer) === "jackpot") {
          // Include any delay scheduled inside Web Audio, not only the JS call.
          const delay = Math.max(0, (args[0] ?? 0) - node.context.currentTime);
          const offset = args[1] ?? 0;
          timing.jackpot.push(performance.now() + (delay - offset) * 1000);
          // The reverse starts in the same task as the sample. Observing
          // its DOM mutations afterwards includes all synchronous painting
          // work, which can take hundreds of milliseconds on a busy runner.
          const beforeAlign = !timing.align;
          queueMicrotask(() => {
            timing.alignWithJackpot =
              beforeAlign &&
              Math.abs(delay - offset) < 0.15 &&
              !!document.querySelector(
                '.frame[data-jackpot][data-reveal="align"]',
              );
          });
          timing.peak = highNote(node.buffer);
          const out = node.context.destination;
          muted &&= out instanceof GainNode && out.gain.value === 0;
        }
      }
      return Reflect.apply(fn, node, args);
    },
  });
  const nodes = OscillatorNode.prototype;
  nodes.start = new Proxy(Reflect.get(nodes, "start"), {
    apply(fn, node: OscillatorNode, args: [number?]) {
      started.set(node, args[0] ?? node.context.currentTime);
      return Reflect.apply(fn, node, args);
    },
  });
  nodes.stop = new Proxy(Reflect.get(nodes, "stop"), {
    apply(fn, node: OscillatorNode, args: [number?]) {
      const now = node.context.currentTime;
      const length = (args[0] ?? 0) - (started.get(node) ?? now);
      const is = (n: number) => Math.abs(length - n) < 0.00005;
      const group =
        is(0.119) || is(0.255)
          ? "session"
          : is(0.966)
            ? "bonus"
            : is(3)
              ? "guide"
              : null;
      if (group && !active.has(node)) {
        heard[group]++;
        const out = node.context.destination;
        muted &&= out instanceof GainNode && out.gain.value === 0;
        active.add(node);
        node.addEventListener("ended", () => active.delete(node));
      } else if (!args[0] || args[0] <= now) active.delete(node);
      return Reflect.apply(fn, node, args);
    },
  });
  window.awardNotes = () => ({ ...heard, active: active.size, muted });
}
const read = (page: Page) => page.evaluate(() => window.awardNotes());
const timing = (page: Page) => page.evaluate(() => window.bonusStart());
const silence = { session: 0, bonus: 0, guide: 0, active: 0, muted: true };
async function round(page: Page) {
  await page.click("#lowerPanel");
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
  for (const key of ["2", "1"]) await page.keyboard.press(key);
  expect(await read(page)).toEqual(silence);
  await page.keyboard.press("3");
  expect(await read(page)).toEqual(silence);
  expect((await timing(page)).jackpot).toEqual([]);
  await page.click("#lowerPanel");
  if ((await page.locator("#reels").getAttribute("aria-busy")) === "true")
    // A lever freeze keeps the glass dark until it turns into a win.
    await expect(
      page.locator('.light-guide, .frame[data-reveal="freeze"]').first(),
    ).toBeVisible();
}
async function reset(page: Page) {
  await page.evaluate(() => localStorage.clear());
  await page.reload();
}
test.beforeEach(async ({ page }) => {
  await observeTakes(page);
  await page.addInitScript(observeAwards);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
});
test("セッション3種は予告音で青く点灯。旧12音を重ねず、再入力でも鳴らさない", async ({
  page,
}) => {
  // The plate lasts three seconds. Keep it mounted through the lever
  // response and retry even when the runner takes longer to paint it.
  await pauseAwardClock(page);
  await reset(page);
  for (const flag of ["cz", "high", "extra"]) {
    await readyTakes(page);
    await forceNext(page, flag);
    await round(page);
    expect(await read(page)).toMatchObject({
      session: 0,
      bonus: 0,
      guide: 0,
      muted: true,
    });
    await expect(page.locator(".light-guide")).toHaveAttribute(
      "data-tone",
      "cyan",
    );
    expect(await timing(page)).toMatchObject({
      jackpot: [],
      reveal: 1,
      old: 0,
    });
    await page.keyboard.press("Space");
    await expect(page.locator(".light-guide")).toBeVisible();
    await expect.poll(async () => (await read(page)).active).toBe(0);
    await reset(page);
  }
});
test("突入札を消さずに音を切り替え、停止・メニュー・復元で当選音を繰り返さない", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Math.random = () => 0.99;
  });
  await page.reload();
  await forceNext(page, "cz");
  await round(page);
  expect(await timing(page)).toMatchObject({ jackpot: [], old: 0, reveal: 1 });
  const card = page.locator('#awardArt[data-kind="cz"]');
  await expect(card).toBeVisible();
  await expect(page.locator("main")).toHaveAttribute("data-music", "cz");
  await page.keyboard.press("3");
  for (const enabled of [false, true]) {
    await page.click("#sound");
    await expect(page.locator("#sound")).toHaveAttribute(
      "aria-pressed",
      String(enabled),
    );
    await expect(card).toBeVisible();
  }
  await page.click("#menu");
  await page.click("#ok");
  for (const key of "21") await page.keyboard.press(key);
  await expect(card).toBeVisible();
  expect(await read(page)).toEqual(silence);
  await page.reload();
  await expect(card).toBeVisible();
  await page.click("#lowerPanel");
  await expect(card).toBeHidden();
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator("main")).toHaveAttribute("data-music", "cz");
  expect(await read(page)).toEqual(silence);
});

for (const [view, label] of [["normal", "通常"]]) {
  const guide = view === "normal";
  const step = guide
    ? "逆回転の開始から2秒でセッション柄が揃う"
    : "導光板を挟まず本回転";
  test(
    "セッション成功の" +
      label +
      "時は" +
      (guide ? "レバーのフリーズ後に" : "レバーで") +
      "大当り音が一度だけ鳴り、" +
      step,
    async ({ page }) => {
      await readyTakes(page);
      await forceDetails(page, "high", {
        game: "2",
        result: "now",
        role: "bell",
        freeze: "green",
      });
      await round(page);
      expect(await read(page)).toEqual(silence);
      await expect
        .poll(async () => (await timing(page)).jackpot.length, {
          timeout: 7500,
        })
        .toBe(1);
      if (guide)
        await expect
          .poll(async () => (await timing(page)).landed, {
            intervals: [50, 100, 125],
          })
          .toBeGreaterThan(0);
      const fresh = await timing(page);
      expect(fresh).toMatchObject({ old: 0, reveal: 0, peak: 2000 });
      if (guide) {
        expect(fresh).toMatchObject({
          plates: 1,
          guideAtLanding: true,
          covered: true,
          flowers: 3,
        });
        expect(fresh.align).toBeGreaterThan(0);
        const since = fresh.jackpot[0];
        expect(fresh.alignWithJackpot).toBe(true);
        const difference = fresh.landed - (since + fresh.peak);
        expect(difference).toBeGreaterThanOrEqual(-80);
        expect(difference).toBeLessThan(375);
      } else {
        await expect(page.locator(".lcd > .light-guide")).toHaveCount(0);
        expect(fresh.align).toBe(0);
        expect(fresh.landed).toBe(0);
      }
      // A primed card already waits under the plate; wait for its text.
      await expect(
        page.locator("#awardArt[data-confirmed]:not([data-primed])"),
      ).toBeVisible({ timeout: 6500 });
      const flash = await page.evaluate(() => window.awardFlash());
      if (guide) {
        expect(flash.afterglow).toBe(true);
        const release = flash.release - (fresh.jackpot[0] + fresh.peak + 2500);
        expect(release).toBeGreaterThanOrEqual(-80);
        expect(release).toBeLessThan(375);
      } else expect(flash).toEqual({ afterglow: false, release: 0 });
      await expect(page.locator(".spinning")).toHaveCount(3);
      await expect(page.locator(".light-guide")).toHaveCount(0);
      await page.click("#lowerPanel");
      expect(await timing(page)).toEqual(fresh);
      expect(await read(page)).toEqual(silence);
      await expect.poll(async () => (await read(page)).active).toBe(0);
    },
  );
}
test("セッション試写と当選演出はミュート・SE 0を守る", async ({ page }) => {
  await readyTakes(page);
  await openDebug(page, "films");
  await page.click('[data-preview="session"]');
  expect(await read(page)).toEqual(silence);
  await page.click("#lowerPanel");
  expect(await read(page)).toEqual(silence);
  // Muting also cuts a fade whose ended event has not arrived yet, which
  // rewrites its stop. Compare the starts: no new take may begin.
  const played = async () =>
    (await playLog(page))
      .filter((t) => t.key === "jackpot" || t.key === "reveal")
      .map(({ key, at, gain, offset }) => ({ key, at, gain, offset }));
  const beforeMute = await played();
  expect(beforeMute.map((t) => t.key)).toEqual(["reveal"]);
  const take = (await playLog(page)).find((t) => t.key === "reveal");
  expect(take?.stop).toBeDefined();
  expect((await timing(page)).jackpot ?? []).toHaveLength(0);
  await page.click("#sound");
  await openDebug(page, "films");
  await page.click('[data-preview="session"]');
  await page.click("#lowerPanel");
  expect(await played()).toEqual(beforeMute);
  await forceNext(page, "cz");
  await page.click("#lowerPanel");
  for (const key of ["1", "2", "3"]) await page.keyboard.press(key);
  await page.click("#lowerPanel");
  await expect(page.locator(".light-guide")).toBeVisible();
  expect(await read(page)).toEqual(silence);
  await reset(page);
  await page.click("#menu");
  await page.fill("#fx", "0");
  await page.click("#ok");
  await openDebug(page, "films");
  await page.click('[data-preview="session"]');
  await page.click("#lowerPanel");
  expect(await played()).toEqual([]);
  await forceNext(page, "judge");
  await round(page);
  expect(await read(page)).toEqual(silence);
  expect((await timing(page)).jackpot).toEqual([]);
});

test("上位CZから直接ライブに復帰するときも、色付きの停止から虹の逆回転でセッション柄を揃える", async ({
  page,
}) => {
  await readyTakes(page);
  await forceDetails(page, "extra", {
    result: "now",
    game: "4",
    role: "replay",
    freeze: "red",
  });
  await round(page);
  await expect(page.locator('.frame[data-reveal="freeze"]')).toHaveCount(1);
  // The rainbow reversal follows the red one and lands the session symbols.
  await expect(
    page.locator('.frame[data-jackpot][data-reveal="align"]'),
  ).toHaveCount(1, { timeout: 7500 });
  await expect(
    page.locator(".lcd > .light-guide[data-tone=rainbow]"),
  ).toBeVisible();
  await expect(page.locator("#awardArt[data-kind=upper]")).toBeHidden();
  await expect(
    page.locator('.frame[data-reveal="session"] .hit-lit'),
  ).toHaveCount(3, { timeout: 9000 });
  await expect(page.locator(".light-guide,.frame[data-reveal]")).toHaveCount(
    0,
    { timeout: 9000 },
  );
  await expect(page.locator("#awardArt[data-kind=upper]")).toBeVisible();
  await expect(page.locator(".spinning")).toHaveCount(3);
  const seen = await timing(page);
  expect(seen.align).toBeGreaterThan(0);
  expect(seen.landed).toBeGreaterThan(seen.align);
  // The bonus notice rings with the rainbow reverse, not after it.
  expect(seen.jackpot).toHaveLength(1);
  expect(seen.alignWithJackpot).toBe(true);
});
