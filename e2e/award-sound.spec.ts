import type { Page } from "@playwright/test";
import { forceDetails, forceNext, openDebug } from "./debug.ts";
import { test, expect } from "./fixtures.ts";

declare global {
  interface Window {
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
test("CZ成功時は導光板の音だけ。動画オフ・動き抑制時は短い2段上昇の音だけ", async ({
  page,
}) => {
  for (const view of ["normal", "off", "reduce"]) {
    await reset(page);
    if (view === "off") {
      await page.click("#menu");
      await page.selectOption("#moviesMode", "off");
      await page.click("#ok");
    }
    if (view === "reduce") await page.emulateMedia({ reducedMotion: "reduce" });
    await forceDetails(page, "high", {
      game: "2",
      result: "now",
      role: "bell",
      lock: "1",
    });
    await round(page);
    const guide = view === "normal";
    expect(await read(page)).toMatchObject({
      guide: guide ? 5 : 0,
      bonus: guide ? 0 : 5,
      session: 0,
      muted: true,
    });
    await expect(page.locator(".lcd > .light-guide")).toHaveCount(
      guide ? 1 : 0,
    );
    await page.click("#lowerPanel");
    await expect.poll(async () => (await read(page)).active).toBe(0);
  }
});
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
