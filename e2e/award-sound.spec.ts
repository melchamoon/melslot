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
      old: number;
      reveal: number;
      jackpot: number[];
    };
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
    old: 0,
    reveal: 0,
    jackpot: [] as number[],
  };
  window.bonusStart = () => timing;
  new MutationObserver(() => {
    if (!timing.landed && document.querySelector(".frame[data-bar-flash]")) {
      timing.landed = performance.now();
      timing.plates = document.querySelectorAll(".light-guide").length;
    }
    if (!timing.align && document.querySelector(".frame[data-jackpot]"))
      timing.align = performance.now();
  }).observe(document, {
    subtree: true,
    childList: true,
    attributeFilter: ["data-jackpot", "data-bar-flash"],
  });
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
    await expect(page.locator(".light-guide")).toBeVisible();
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

for (const kind of ["high", "extra"]) {
  test(
    kind + " BARの着地で大当り音と導光板を一度だけ開始する",
    async ({ page }) => {
      await readyTakes(page);
      await forceDetails(page, kind, {
        game: "2",
        result: "now",
        role: "bell",
      });
      await round(page);
      await expect(page.locator(".bar-cut")).toBeVisible();
      for (const key of "31") await page.keyboard.press(key);
      expect((await timing(page)).jackpot).toEqual([]);
      await expect(page.locator("#awardArt")).toBeHidden();
      await page.keyboard.press("2");
      await expect(page.locator(".frame[data-bar-flash] .hit-lit")).toHaveCount(
        3,
      );
      await expect(page.locator("#awardArt")).toBeVisible();
      await expect(
        page.locator(".light-guide[data-tone=rainbow]"),
      ).toBeVisible();
      const seen = await timing(page);
      expect(seen.jackpot).toHaveLength(1);
      expect(seen.align).toBe(0);
      expect(seen.plates).toBe(1);
      expect(Math.abs(seen.landed - seen.jackpot[0])).toBeLessThan(375);
      await page.keyboard.press("Space");
      await expect(page.locator(".spinning")).toHaveCount(3);
      expect((await timing(page)).jackpot).toEqual(seen.jackpot);
      expect(await read(page)).toEqual(silence);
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
