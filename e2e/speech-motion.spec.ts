import type { Page } from "@playwright/test";
import { forceDetails, openDebug } from "./debug.ts";
import { expect, test } from "./fixtures.ts";

declare global {
  interface Window {
    entrances: { el: Element; animation: Animation }[];
  }
}
// Keep the browser's interpolation. Pause only the speech slide so the
// three screenshots capture the same instants on fast and slow runners.
function observeEntrances() {
  window.entrances = [];
  const proto = Element.prototype;
  proto.animate = new Proxy(Reflect.get(proto, "animate"), {
    apply(fn, el: Element, args: Parameters<Element["animate"]>) {
      const animation: Animation = Reflect.apply(fn, el, args);
      const options = args[1];
      if (typeof options === "object" && options.id === "speech-enter") {
        animation.pause();
        animation.currentTime = 0;
        window.entrances.push({ el, animation });
      }
      return animation;
    },
  });
}
const count = (page: Page) => page.evaluate(() => window.entrances.length);
async function frame(page: Page, ms: number) {
  return page.evaluate((time) => {
    const { el, animation } = window.entrances.at(-1)!;
    animation.currentTime = time;
    const css = getComputedStyle(el);
    return {
      id: el.id || el.classList[0],
      speaker: el.querySelector("b")?.dataset.speaker,
      duration: animation.effect?.getTiming().duration,
      opacity: Number(css.opacity),
      x: Number.parseFloat(css.translate) || 0,
    };
  }, ms);
}
async function talk(page: Page, role = "replay", kind = "high") {
  await forceDetails(page, kind, {
    result: "miss",
    role,
    freeze: "none",
  });
  await page.click("#lowerPanel");
  await expect(page.locator(".lyric img")).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(observeEntrances);
  await page.goto("/");
});

test("顔と吹き出しを交代時だけ左右からフェード。第1停止・メニュー・再読込は静止", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 320, height: 568 });
  // A weak role in a high session no longer promises a win, so its line is
  // not red. Wagakki keeps the red line for every rare role.
  await talk(page, "cherry", "extra");
  const roots = page.locator(".lcd");
  for (const speaker of [1, 2]) {
    expect(await count(page)).toBe(speaker);
    const frames = [];
    for (const ms of [0, 45, 215]) {
      frames.push(await frame(page, ms));
      await roots.screenshot({
        path: info.outputPath("bubble-" + speaker + "-" + ms + ".png"),
      });
    }
    const [start, mid, end] = frames;
    expect(start).toMatchObject({ id: "lyric", duration: 215 });
    expect(start.speaker).toMatch(/^[MN]$/);
    expect((start.speaker === "M" ? -1 : 1) * start.x).toBeGreaterThan(2);
    expect(Math.abs(mid.x)).toBeLessThan(Math.abs(start.x));
    expect(mid.opacity).toBeGreaterThan(start.opacity);
    expect(mid.opacity).toBeLessThan(end.opacity);
    expect(end).toMatchObject({ opacity: 1, x: 0 });
    if (speaker === 1) {
      await page.keyboard.press("1");
      await page.click("#menu");
      await page.click("#ok");
      expect(await count(page)).toBe(1);
      await page.keyboard.press("2");
      await expect(page.locator(".lyric")).not.toHaveAttribute(
        "data-actor",
        start.speaker!,
      );
    }
  }
  const reply = page.locator(".lyric");
  const face = reply.locator("b");
  const reference = await face.elementHandle();
  const describe = () =>
    reply.evaluate((el) => ({
      words: el.textContent,
      actor: el.getAttribute("data-actor"),
      mood: el.querySelector("b")?.dataset.expression,
      color: getComputedStyle(el).color,
    }));
  const spoken = await describe();
  expect(spoken.color).toBe("rgb(146, 21, 49)");
  await page.keyboard.press("3");
  expect(await describe()).toEqual(spoken);
  expect(await reference.evaluate((el) => el.isConnected)).toBe(true);
  expect(await count(page)).toBe(2);
  await page.reload();
  await expect(page.locator(".lyric img")).toBeVisible();
  expect(await describe()).toEqual(spoken);
  expect(await count(page)).toBe(0);
});
test("動画の字幕は1回だけフェード。スキップで話者ごと消える", async ({
  page,
}) => {
  await openDebug(page, "films");
  await page.click('[data-preview="session"]');
  await expect(page.locator("#filmLine")).toContainText("合図、聞こえた");
  await expect.poll(() => count(page)).toBe(1);
  expect(await frame(page, 45)).toMatchObject({
    id: "filmLine",
    duration: 215,
  });
  await page.click("#sound");
  await page.click("#lowerPanel");
  await expect(page.locator("#filmLine")).toBeEmpty();
  expect(await count(page)).toBe(1);
});
for (const calm of ["reduce", "major", "off"]) {
  test(calm + "では顔とセリフをすぐに読み取れる", async ({ page }) => {
    if (calm === "reduce") await page.emulateMedia({ reducedMotion: "reduce" });
    else {
      await page.click("#menu");
      await page.selectOption("#moviesMode", calm);
      await page.click("#ok");
    }
    await talk(page);
    await page.keyboard.press("1");
    await page.keyboard.press("2");
    await expect(page.locator(".lyric")).toHaveCSS("opacity", "1");
    expect(await count(page)).toBe(0);
  });
}

test("自動消化と字幕オフでは新しい吹き出しを動かさない", async ({ page }) => {
  await forceDetails(page, "high", {
    result: "miss",
    role: "replay",
    freeze: "none",
  });
  await openDebug(page, "run");
  await page.selectOption("#autoSpeed", "1");
  await page.click("#auto");
  await expect(page.locator("main")).toHaveAttribute("data-calm", "");
  await expect(page.locator("#games")).not.toHaveText("0");
  await openDebug(page, "run");
  await page.click("#auto");
  expect(await count(page)).toBe(0);
  await page.click("#menu");
  await page.selectOption("#subtitles", "off");
  await page.click("#ok");
  await openDebug(page, "films");
  await page.click('[data-preview="session"]');
  await expect(page.locator("#filmLine")).toContainText("合図、聞こえた");
  await expect(page.locator("#filmLine")).toBeHidden();
  expect(await count(page)).toBe(0);
});
