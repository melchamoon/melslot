import { initial } from "../src/engine/game.ts";
import { observeChimes, readyChimes } from "./chimes.ts";
import type { Page } from "@playwright/test";
import { forceDetails, forceNext, openDebug } from "./debug.ts";
import { createSave, expect, test } from "./fixtures.ts";

declare global {
  interface Window {
    bubbles: () => {
      played: number;
      active: number;
      muted: boolean;
      overlap: boolean;
    };
  }
}
// Identify get.mp3 separately from the cherry cue. Keep the actual decoder,
// scheduling and zero-gain destination. Count starts, not DOM changes.
function observeBubbles() {
  const active = new Set<AudioBufferSourceNode>();
  const ending = new WeakSet<AudioBufferSourceNode>();
  let overlap = false;
  let played = 0;
  let muted = true;
  window.bubbles = () => ({ played, active: active.size, muted, overlap });
  const nodes = AudioBufferSourceNode.prototype;
  nodes.stop = new Proxy(Reflect.get(nodes, "stop"), {
    apply(fn, node: AudioBufferSourceNode, args: [number?]) {
      if (!args[0] || args[0] <= node.context.currentTime + 0.04)
        ending.add(node);
      return Reflect.apply(fn, node, args);
    },
  });
  nodes.start = new Proxy(Reflect.get(nodes, "start"), {
    apply(
      fn,
      node: AudioBufferSourceNode,
      args: Parameters<AudioBufferSourceNode["start"]>,
    ) {
      const sample = node.buffer;
      if (
        sample?.numberOfChannels === 1 &&
        window.chimes.name(sample) === "dialogue" &&
        Math.abs(sample.duration - 1.28) < 0.09
      ) {
        const out = node.context.destination;
        muted &&= out instanceof GainNode && out.gain.value === 0;
        overlap ||= [...active].some((voice) => !ending.has(voice));
        played++;
        active.add(node);
        node.addEventListener("ended", () => active.delete(node));
      }
      return Reflect.apply(fn, node, args);
    },
  });
}
const read = (page: Page) => page.evaluate(() => window.bubbles());
const played = (page: Page, n: number) =>
  expect
    .poll(() => read(page))
    .toMatchObject({ played: n, muted: true, overlap: false });
// Only wagakki still locks its stops. Normal and high sessions freeze levers.
async function talk(page: Page) {
  await forceDetails(page, "high", {
    result: "miss",
    role: "replay",
    freeze: "none",
  });
  await page.click("#lowerPanel");
}
async function movie(page: Page) {
  await createSave(page);
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem("melslot.v2")!);
    data.s.movies.session = 1;
    localStorage.setItem("melslot.v2", JSON.stringify(data));
  });
  await page.reload();
  await openDebug(page, "films");
  await page.click('[data-preview="session"]');
}
test.beforeEach(async ({ page }) => {
  await page.addInitScript(observeChimes);
  await page.addInitScript(observeBubbles);
  await page.goto("/");
});

test("吹き出しが現れた時と話者の交代で各1回。メニュー、同じセリフ、再読込では鳴らない", async ({
  page,
}) => {
  await talk(page);
  const line = page.locator(".lyric");
  await expect(line.locator("img")).toBeVisible();
  const speaker = await line.getAttribute("data-actor");
  await played(page, 1);
  await page.keyboard.press("1");
  await page.click("#menu");
  await expect.poll(() => read(page)).toMatchObject({ active: 0 });
  await page.click("#ok");
  await expect(line).toHaveAttribute("data-actor", speaker!);
  await page.keyboard.press("2");
  await expect(line).not.toHaveAttribute("data-actor", speaker!);
  await played(page, 2);
  const reply = await line.innerText();
  await page.reload();
  await readyChimes(page);
  await expect(line.locator("img")).toBeVisible();
  await page.click("#sound");
  await page.click("#sound");
  await page.keyboard.press("3");
  await expect(line).toHaveText(reply);
  await expect(line.locator("img")).toBeVisible();
  await played(page, 0);
});
test("一人のセリフは3停止・BET・読込をまたいで一度だけ鳴り、会話のない次レバーで消える", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.evaluate(
    (s) => {
      localStorage.setItem("melslot.v2", JSON.stringify({ s, sound: true }));
    },
    { ...initial(), games: 4, since: 4, manualBet: true },
  );
  await page.reload();
  await readyChimes(page);
  await forceNext(page, "miss");
  await page.click("#lowerPanel");
  await page.click("#lowerPanel");
  const line = page.locator(".lcd > .lyric");
  const words = "次の曲はツーバスだよ。";
  await expect(line).toHaveText(words);
  const face = await line.locator("img[alt=ナギ]").elementHandle();
  await played(page, 1);
  for (const key of ["1", "2", "3", "Space"]) {
    await page.keyboard.press(key);
    await expect(line).toHaveText(words);
    expect(await face.evaluate((el) => el.isConnected)).toBe(true);
    await played(page, 1);
  }
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "lever",
  );
  await page.reload();
  await readyChimes(page);
  await expect(line).toHaveText(words);
  await expect(line.locator("img[alt=ナギ]")).toBeVisible();
  await played(page, 0);
  await forceNext(page, "bell");
  await page.click("#lowerPanel");
  await expect(line).toBeEmpty();
  await played(page, 0);
});
test("吹き出しの声は全体ミュートとSEゼロで停止する", async ({ page }) => {
  await talk(page);
  await expect(page.locator(".lyric img")).toBeVisible();
  await played(page, 1);
  await page.keyboard.press("1");
  await page.click("#sound");
  await page.keyboard.press("2");
  await page.keyboard.press("3");
  await page.click("#sound");
  await page.click("#menu");
  await page.locator("#fx").press("Home");
  await expect(page.locator("#fx")).toHaveValue("0");
  await page.click("#ok");
  await talk(page);
  await expect(page.locator(".lyric img")).toBeVisible();
  for (const key of "123") await page.keyboard.press(key);
  await expect
    .poll(() => read(page))
    .toEqual({ played: 1, active: 0, muted: true, overlap: false });
});
test("動画とシアターも字幕に同期。スキップで止まり、同じ字幕の再表示で重ならない", async ({
  page,
}) => {
  await movie(page);
  await expect(page.locator("#filmLine")).toContainText("合図、聞こえた");
  await played(page, 1);
  await page.click("#lowerPanel");
  await expect(page.locator("#filmLine")).toBeEmpty();
  await expect.poll(() => read(page)).toMatchObject({ active: 0 });
  await page.click("#menu");
  await page.click("#story");
  await page.click("#theater");
  await page.click('[data-clip="session"]');
  await expect(page.locator("#caption")).toContainText("合図、聞こえた");
  await played(page, 2);
  await page.click("#screening");
  await expect
    .poll(() => read(page))
    .toEqual({ played: 2, active: 0, muted: true, overlap: false });
});
test("字幕オフでは会話SEを鳴らさず、途中で表示に戻しても同じ発話は無音", async ({
  page,
}) => {
  await page.click("#menu");
  await page.selectOption("#subtitles", "off");
  await page.click("#ok");
  await movie(page);
  await expect(page.locator("#filmLine")).toContainText("合図、聞こえた");
  await expect(page.locator("#filmLine")).toBeHidden();
  await page.click("#lowerPanel");
  await page.click("#menu");
  await page.click("#story");
  await page.click("#theater");
  await page.click('[data-clip="session"]');
  await expect(page.locator("#caption")).toContainText("合図、聞こえた");
  await page.click("#screening");
  await page.click("#panel .close-button");
  await played(page, 0);
  await talk(page);
  await expect(page.locator(".lyric")).toBeEmpty();
  await page.click("#menu");
  await page.selectOption("#subtitles", "on");
  await page.click("#ok");
  await expect(page.locator(".lyric img")).toBeVisible();
  await page.keyboard.press("1");
  await played(page, 0);
  await page.keyboard.press("2");
  await played(page, 1);
});
test("押し順ナビと演出結果は無音。続けて話者を切り替える時は前の効果音を止める", async ({
  page,
}) => {
  await page.click("#menu");
  await page.selectOption("#moviesMode", "off");
  await page.click("#ok");
  await forceNext(page, "at");
  await page.click("#lowerPanel");
  for (const key of "132") await page.keyboard.press(key);
  await forceNext(page, "common");
  await page.click("#lowerPanel");
  await expect(page.locator("#awardArt")).toContainText("プロローグBONUS");
  for (const key of "132") await page.keyboard.press(key);
  await forceNext(page, "bell");
  await page.click("#lowerPanel");
  await expect(page.locator('#bonusOrder > [data-nav="1"].next')).toBeVisible();
  await expect(page.locator(".lyric")).toBeEmpty();
  for (const key of "123") await page.keyboard.press(key);
  await played(page, 0);
  await talk(page);
  await played(page, 1);
  await page.keyboard.press("1");
  await page.keyboard.press("3");
  await played(page, 2);
  await page.keyboard.press("2");
  await expect
    .poll(() => read(page))
    .toEqual({ played: 2, active: 0, muted: true, overlap: false });
});
