import type { Page } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import { forceNext } from "./debug.ts";
import { test, expect } from "./fixtures.ts";

type Clip = "strike" | "jackpot" | "encore";
interface SoundLog {
  played: Clip[];
  playing: Clip[];
  drums: number[];
  muted: boolean;
}
declare global {
  interface Window {
    reelCues: () => SoundLog;
  }
}

// Observe the decoded stereo buffers. Music loops and other samples cannot
// count as reel hits. The muted test destination remains in the graph.
function listen() {
  Math.random = () => 0.98;
  const playing = new Map<AudioBufferSourceNode, Clip>();
  const played: Clip[] = [],
    drums: number[] = [];
  let muted = true;
  const samples = AudioBufferSourceNode.prototype;
  samples.start = new Proxy(Reflect.get(samples, "start"), {
    apply(start, node: AudioBufferSourceNode, args: number[]) {
      const b = node.buffer;
      if (
        b &&
        !node.loop &&
        b.numberOfChannels === 2 &&
        b.sampleRate === 44100
      ) {
        const clip =
          b.length === 88200
            ? "strike"
            : b.length === 308700
              ? "encore"
              : b.length === 441000
                ? "jackpot"
                : null;
        if (clip) {
          playing.set(node, clip);
          played.push(clip);
          node.addEventListener("ended", () => playing.delete(node));
          const output = node.context.destination;
          muted &&= output instanceof GainNode && output.gain.value === 0;
        }
      }
      return Reflect.apply(start, node, args);
    },
  });
  const params = AudioParam.prototype;
  params.setValueAtTime = new Proxy(Reflect.get(params, "setValueAtTime"), {
    apply(fn, param: AudioParam, args: number[]) {
      if ([185, 240, 3170].includes(args[0])) drums.push(args[0]);
      return Reflect.apply(fn, param, args);
    },
  });
  window.reelCues = () => ({
    played,
    playing: [...playing.values()],
    drums,
    muted,
  });
}
const read = (page: Page) => page.evaluate(() => window.reelCues());
const lever = (page: Page) => page.keyboard.press("Space");
const tally = (page: Page) =>
  expect.poll(async () => (await read(page)).played);
async function stop(page: Page, keys = "213") {
  for (const key of keys) await page.keyboard.press(key);
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(listen);
  await page.goto("/");
});

test("三つの停止は有効入力ごとに専用音が一回。空振り・同じリール・復帰で繰り返さない", async ({
  page,
}) => {
  await stop(page, "1");
  await forceNext(page, "miss");
  await lever(page);
  await tally(page).toEqual([]);
  await stop(page, "33");
  await tally(page).toEqual(["strike"]);
  await expect(page.locator(".spinning")).toHaveCount(2);
  await page.getByLabel("左リール停止").click();
  await tally(page).toEqual(["strike", "strike"]);
  await page.locator(".reel").nth(1).click();
  await stop(page, "132");
  await tally(page).toEqual(["strike", "strike", "strike"]);
  expect(await read(page)).toMatchObject({ drums: [], muted: true });
  await forceNext(page, "miss");
  await lever(page);
  await stop(page, "1");
  await page.reload();
  await expect(page.locator(".spinning")).toHaveCount(2);
  await stop(page, "1");
  await tally(page).toEqual([]);
  await stop(page, "32");
  await tally(page).toEqual(["strike", "strike"]);
  expect((await read(page)).drums).toEqual([]);
});

async function beforeEncore(page: Page, upper: boolean) {
  const s = {
    ...initial(),
    mode: "rush",
    games: 80,
    at: 1,
    phase: "main",
    left: 1,
    track: upper ? "guitar" : "drum",
    upper,
    manualBet: true,
  };
  await page.evaluate((state) => {
    localStorage.setItem(
      "melslot.v1",
      JSON.stringify({ s: state, sound: true, levels: {} }),
    );
  }, s);
  await page.reload();
  await lever(page);
  await lever(page);
  await stop(page);
  await lever(page);
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "lever",
  );
  await tally(page).toEqual(["strike", "strike", "strike"]);
}

for (const upper of [false, true]) {
  test(
    (upper ? "上位" : "通常") +
      "アンコールの初回レバーだけで専用曲。BET・メニュー・保留・再読込では重ねない",
    async ({ page }) => {
      await beforeEncore(page, upper);
      await forceNext(page, "strong");
      await lever(page);
      const stage = page.locator("#stage");
      await expect(stage).toHaveText((upper ? "上位" : "") + "アンコール");
      await tally(page).toEqual(["strike", "strike", "strike", "encore"]);
      await page.click("#menu");
      await page.click("#ok");
      await stop(page);
      await expect(page.locator('#stStory[data-step="v"]')).toBeVisible();
      await forceNext(page, "miss");
      await lever(page);
      await lever(page);
      await expect(page.locator(".frame[data-chance]")).toBeVisible();
      await expect(
        page.locator(".light-guide[data-tone=silver]"),
      ).toBeVisible();
      await expect(page.locator(".spinning")).toHaveCount(3);
      await tally(page).toEqual([
        "strike",
        "strike",
        "strike",
        "encore",
        "strike",
        "strike",
        "strike",
      ]);
      expect((await read(page)).muted).toBe(true);
      await stop(page, "1");
      await page.reload();
      await expect(page.locator(".spinning")).toHaveCount(2);
      await stop(page, "23");
      await tally(page).toEqual(["strike", "strike"]);
    },
  );
}

test("アンコール初回を消音したら停止も無音。解除後は次の有効操作だけ発音する", async ({
  page,
}) => {
  await beforeEncore(page, false);
  await page.click("#sound");
  await lever(page);
  await expect(page.locator("#stage")).toHaveText("アンコール");
  await stop(page, "1");
  await page.click("#sound");
  await tally(page).toEqual(["strike", "strike", "strike"]);
  await stop(page, "23");
  await lever(page);
  await lever(page);
  await tally(page).toEqual(Array(5).fill("strike"));
});

test("大当り音は初回の逆回転から。連打しても一度だけ流れ、次のレバーで消える", async ({
  page,
}) => {
  await forceNext(page, "bonus");
  await lever(page);
  await stop(page);
  await tally(page).toEqual(Array(3).fill("strike"));
  await forceNext(page, "miss");
  await lever(page);
  await expect(page.locator(".frame[data-jackpot]")).toHaveAttribute(
    "data-reveal",
    "align",
  );
  await tally(page).toEqual(["strike", "strike", "strike", "jackpot"]);
  await lever(page);
  await expect(page.locator(".light-guide")).toBeVisible();
  await expect(page.locator("#awardArt[data-confirmed]")).toBeVisible();
  await stop(page);
  expect((await read(page)).playing).toContain("jackpot");
  await tally(page).toEqual([
    "strike",
    "strike",
    "strike",
    "jackpot",
    "strike",
    "strike",
    "strike",
  ]);
  await lever(page);
  await expect
    .poll(async () => (await read(page)).playing)
    .not.toContain("jackpot");
  expect((await read(page)).played.filter((c) => c === "jackpot")).toHaveLength(
    1,
  );
});

for (const [phase, left, upper] of [
  ["intro", 20, false],
  ["main", 50, false],
  ["main", 50, true],
] as const) {
  test(
    (upper ? "上位" : "通常") +
      left +
      "Gの開演音は最初の有効レバーで一度。BET・再開と次のGでは鳴らさない",
    async ({ page }) => {
      const state = {
        ...initial(),
        mode: "rush",
        phase,
        left,
        upper,
        at: 1,
        games: 150,
        manualBet: true,
      };
      await page.evaluate(
        (s) =>
          localStorage.setItem(
            "melslot.v1",
            JSON.stringify({ s, sound: true, levels: {} }),
          ),
        state,
      );
      await page.reload();
      await lever(page);
      await tally(page).toEqual([]);
      await lever(page);
      await tally(page).toEqual(["encore"]);
      await stop(page, "3");
      await tally(page).toEqual(["encore", "strike"]);
      await page.reload();
      await stop(page, "21");
      await lever(page);
      await lever(page);
      await expect(page.locator(".spinning")).toHaveCount(3);
      await tally(page).toEqual(["strike", "strike"]);
      expect((await read(page)).muted).toBe(true);
    },
  );
}

test("LIVE JUDGEは確定の大当り音を1度だけ再生し、判定レバーの着地と各停止を区別する", async ({
  page,
}) => {
  await page.click("#menu");
  await page.selectOption("#moviesMode", "off");
  await page.click("#ok");
  await forceNext(page, "judge");
  await lever(page);
  await stop(page);
  const taps = ["strike", "strike", "strike"];
  await tally(page).toEqual(taps);
  await lever(page);
  await tally(page).toEqual([...taps, "jackpot"]);
  await stop(page);
  await lever(page);
  await expect(page.locator("#judgeView")).toHaveAttribute("data-step", "live");
  await stop(page, "3312");
  const heard = [...taps, "jackpot", ...taps, ...taps];
  await tally(page).toEqual(heard);
  await lever(page);
  await expect(page.locator("#judgeView")).toHaveAttribute(
    "data-step",
    "seven",
  );
  await tally(page).toEqual([...heard, "strike"]);
  await page.reload();
  await expect(page.locator("#judgeView")).toHaveAttribute(
    "data-step",
    "seven",
  );
  expect(await read(page)).toMatchObject({
    played: [],
    drums: [],
    muted: true,
  });
});
