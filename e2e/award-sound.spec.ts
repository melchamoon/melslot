import type { Page } from "@playwright/test";
import { forceDetails, forceNext, openDebug } from "./debug.ts";
import { test, expect } from "./fixtures.ts";

declare global {
  interface Window {
    bonusStart: () => { guide: number; notices: number[] };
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
  let guide = 0;
  const notices: number[] = [];
  window.bonusStart = () => ({ guide, notices });
  const samples = AudioBufferSourceNode.prototype;
  samples.start = new Proxy(Reflect.get(samples, "start"), {
    apply(fn, node: AudioBufferSourceNode, args: number[]) {
      // Allow for MP3 padding differences among the three decoders.
      if (!node.loop && Math.abs((node.buffer?.duration ?? 0) - 4.465) < 0.07)
        notices.push(performance.now());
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
        if (group === "guide" && !guide) guide = performance.now();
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
const silence = { session: 0, bonus: 0, guide: 0, active: 0, muted: true };
async function round(page: Page) {
  await page.click("#lowerPanel");
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
  for (const key of ["2", "1"]) await page.keyboard.press(key);
  expect(await read(page)).toEqual(silence);
  await page.keyboard.press("3");
  expect(await read(page)).toEqual(silence);
  await page.click("#lowerPanel");
  if ((await page.locator("#reels").getAttribute("aria-busy")) === "true")
    await expect(page.locator(".light-guide")).toBeVisible();
}
async function reset(page: Page) {
  await page.evaluate(() => localStorage.clear());
  await page.reload();
}
test.beforeEach(async ({ page }) => {
  await page.addInitScript(observeAwards);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
});
test("CZ3種は同じ12粒の高音を一度だけ鳴らし、スキップで止める", async ({
  page,
}) => {
  for (const flag of ["cz", "high", "extra"]) {
    await forceNext(page, flag);
    await round(page);
    expect(await read(page)).toMatchObject({
      session: 12,
      bonus: 0,
      guide: 0,
      muted: true,
    });
    await expect(page.locator(".light-guide")).toHaveAttribute(
      "data-tone",
      "cyan",
    );
    await page.click("#lowerPanel");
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
  await page.click("#lowerPanel");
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
  expect(await read(page)).toMatchObject({ ...silence, session: 12 });
  await page.reload();
  await expect(card).toBeVisible();
  await page.click("#lowerPanel");
  await expect(card).toBeHidden();
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator("main")).toHaveAttribute("data-music", "cz");
  expect(await read(page)).toEqual(silence);
});

for (const [view, label] of [
  ["normal", "通常"],
  ["major", "軽量"],
  ["off", "動画オフ"],
  ["reduce", "動きの抑制"],
]) {
  const guide = view === "normal" || view === "major";
  const step = guide ? "導光板3秒のあと" : "導光板を挟まず";
  test(
    "CZ成功の" + label + "時は" + step + "本回転と専用確定音を一度だけ開始",
    async ({ page }) => {
      if (view === "off" || view === "major") {
        await page.click("#menu");
        await page.selectOption("#moviesMode", view);
        await page.click("#ok");
      }
      if (view === "reduce")
        await page.emulateMedia({ reducedMotion: "reduce" });
      await forceDetails(page, "high", {
        game: "2",
        result: "now",
        role: "bell",
        lock: "1",
      });
      await round(page);
      expect(await read(page)).toMatchObject({
        guide: guide ? 5 : 0,
        bonus: 0,
        session: 0,
        muted: true,
      });
      await expect(page.locator(".lcd > .light-guide")).toHaveCount(
        guide ? 1 : 0,
      );
      if (guide) {
        expect(await page.evaluate(() => window.bonusStart().notices)).toEqual(
          [],
        );
        await expect(page.locator("#awardArt")).toBeHidden();
      }
      await expect(page.locator("#awardArt[data-confirmed]")).toBeVisible();
      await expect(page.locator(".spinning")).toHaveCount(3);
      await expect(page.locator(".light-guide")).toHaveCount(0);
      await expect
        .poll(() => page.evaluate(() => window.bonusStart().notices.length))
        .toBe(1);
      const fresh = await page.evaluate(() => window.bonusStart());
      if (guide) {
        expect(fresh.guide).toBeGreaterThan(0);
        expect(fresh.notices[0] - fresh.guide).toBeGreaterThanOrEqual(2950);
      } else expect(fresh.guide).toBe(0);
      await page.click("#lowerPanel");
      expect(await page.evaluate(() => window.bonusStart())).toEqual(fresh);
      await expect.poll(async () => (await read(page)).active).toBe(0);
    },
  );
}
test("ボーナスの動画プレビューは短い確定音を1回ずつ。停止、ミュート、SE 0で残さない", async ({
  page,
}) => {
  let bonus = 0;
  for (const clip of [
    "bonus",
    "double",
    "episode",
    "blue",
    "premium",
    "countdown",
  ]) {
    await openDebug(page, "films");
    await page.click('[data-preview="' + clip + '"]');
    bonus += 5;
    expect(await read(page)).toMatchObject({ ...silence, bonus, active: 5 });
    await page.click("#lowerPanel");
    expect(await read(page)).toEqual({ ...silence, bonus });
  }
  await page.click("#sound");
  await forceNext(page, "cz");
  await page.click("#lowerPanel");
  for (const key of ["1", "2", "3"]) await page.keyboard.press(key);
  await page.click("#lowerPanel");
  await expect(page.locator(".light-guide")).toBeVisible();
  expect(await read(page)).toEqual({ ...silence, bonus });
  await reset(page);
  await page.click("#menu");
  await page.fill("#fx", "0");
  await page.click("#ok");
  await forceNext(page, "blue");
  await round(page);
  expect(await read(page)).toEqual(silence);
});

test("上位CZから直接ライブに復帰するときは、煽りの後も導光板とBONUS確定音を使わない", async ({
  page,
}) => {
  await forceDetails(page, "extra", {
    result: "now",
    game: "4",
    role: "replay",
    lock: "3",
  });
  await round(page);
  await expect(page.locator("#awardArt[data-kind=upper]")).toBeVisible();
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator(".light-guide,.frame[data-reveal]")).toHaveCount(0);
  expect(await read(page)).toEqual(silence);
});
