import { flowerLanding, flowerUnlock } from "./reveal-times.ts";
import type { Page } from "@playwright/test";
import { initial, start, stop as land } from "../src/engine/game.ts";
import { passEntryTitle } from "./entry-title.ts";
import { enterBonus } from "./bonus-entry.ts";
import { forceDetails, forceNext } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { observeTakes, playLog, readyTakes } from "./takes.ts";

interface SessionLog {
  muted: boolean;
  samples: { offset: number; leading: number }[];
  oldTones: number[];
}
declare global {
  interface Window {
    sessionLog: SessionLog;
  }
}

// Keep Web Audio running behind the muted fixture. Measure the decoded
// stereo buffer at the actual playback offset, including codec padding.
function monitor() {
  Math.random = () => 0.98;
  const log: SessionLog = { muted: true, samples: [], oldTones: [] };
  window.sessionLog = log;
  const source = AudioBufferSourceNode.prototype;
  source.start = new Proxy(Reflect.get(source, "start"), {
    apply(fn, node: AudioBufferSourceNode, args: number[]) {
      const data = node.buffer;
      if (
        data &&
        !node.loop &&
        data.numberOfChannels === 2 &&
        Math.abs(data.duration - 1.523) < 0.06
      ) {
        const output = node.context.destination;
        log.muted &&= output instanceof GainNode && output.gain.value === 0;
        const offset = args[1] ?? 0;
        const channels = [data.getChannelData(0), data.getChannelData(1)];
        const first = Math.min(
          ...channels.map((channel) =>
            channel.findIndex((v) => Math.abs(v) >= 0.05),
          ),
        );
        log.samples.push({ offset, leading: first / data.sampleRate - offset });
      }
      return Reflect.apply(fn, node, args);
    },
  });
  // The removed generic rare-role chime used 660 and 880 Hz.
  const param = AudioParam.prototype;
  param.setValueAtTime = new Proxy(Reflect.get(param, "setValueAtTime"), {
    apply(fn, self: AudioParam, args: number[]) {
      if (args[0] === 660 || args[0] === 880) log.oldTones.push(args[0]);
      return Reflect.apply(fn, self, args);
    },
  });
}
const read = (page: Page) => page.evaluate(() => window.sessionLog);
async function stop(page: Page, order = "123") {
  for (const key of order) await page.keyboard.press(key);
}
async function draw(page: Page, role: string) {
  await forceNext(page, role);
  await page.click("#lowerPanel");
}
async function count(page: Page, total: number) {
  await expect.poll(async () => (await read(page)).samples.length).toBe(total);
  const { samples, muted } = await read(page);
  expect(muted).toBe(true);
  for (const { offset, leading } of samples) {
    expect(offset).toBeGreaterThan(0);
    expect(offset).toBeLessThan(0.1);
    expect(leading).toBeCloseTo(0.001, 4);
  }
}
test.beforeEach(async ({ page }) => {
  await page.addInitScript(monitor);
  const epoch = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: epoch });
  await page.clock.pauseAt(epoch + 60_000);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
});

test("弱・強は第3停止で無音部分を飛ばして1回。途中復元と結果の再表示で二重発音しない", async ({
  page,
}) => {
  await draw(page, "chance");
  await stop(page, "332");
  await count(page, 0);
  await page.reload();
  await count(page, 0);
  await stop(page, "11");
  await count(page, 1);
  await draw(page, "strong");
  await stop(page, "21");
  await count(page, 1);
  await stop(page, "33");
  await count(page, 2);
  await page.reload();
  await page.click("#menu");
  await page.click("#ok");
  await count(page, 0);
});

test("当落を保留する弱セッション目は入賞時だけ発音。告知のセッション柄揃いは無関係", async ({
  page,
}) => {
  await draw(page, "reverse");
  await stop(page);
  await expect(page.locator("#suspense")).toBeVisible();
  await count(page, 1);
  await page.keyboard.press("b");
  await draw(page, "miss");
  await page.clock.fastForward(flowerLanding);
  await expect(page.locator(".frame")).toHaveAttribute(
    "data-reveal",
    "session",
  );
  await count(page, 1);
  await page.clock.runFor(flowerUnlock - flowerLanding);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await stop(page, "321");
  await count(page, 1);
});

test("通常小役は対象外。チェリー・中段チェリー・スイカの旧2音も出さない", async ({
  page,
}) => {
  // Reduced motion chooses the ideal stop, so both aimed roles actually pay.
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const flag of [
    "cherry",
    "melon",
    "replay",
    "bell",
    "miss",
    "middleCherry",
  ]) {
    await draw(page, flag);
    await stop(page);
    await count(page, 0);
    if (["cherry", "melon", "middleCherry"].includes(flag)) {
      const save = await page.evaluate(
        () => JSON.parse(localStorage.getItem("melslot.v2")!).s,
      );
      expect(save).toMatchObject({
        lastRole: flag,
        pay: flag === "melon" ? 5 : 2,
      });
      expect((await read(page)).oldTones).toEqual([]);
    }
  }
});

test("ボーナス確定の直撃だけではセッション入賞音を鳴らさない", async ({
  page,
}) => {
  await draw(page, "judge");
  await stop(page);
  await expect(page.locator("#suspense")).toBeVisible();
  await count(page, 0);
});

test("ボーナス最終ゲームも第3停止で入賞音が鳴り、MAX BETでは繰り返さない", async ({
  page,
}) => {
  // A decided seven keeps its full amount until its first paid game.
  const s = enterBonus(initial(), "bonus");
  expect(start(s, "common", () => 0.98)).toBe(true);
  for (const i of [0, 1, 2]) expect(land(s, i)).toBe(true);
  s.left = 2;
  // Keep the sound settings chosen so far. Replace only the game.
  await page.evaluate((state) => {
    const saved = JSON.parse(localStorage.getItem("melslot.v2") ?? "{}");
    localStorage.setItem(
      "melslot.v2",
      JSON.stringify({ levels: {}, sound: true, ...saved, s: state }),
    );
  }, s);
  await page.reload();
  await draw(page, "chance");
  await expect(page.locator("main")).toHaveAttribute("data-mode", "bonus");
  await stop(page);
  await count(page, 1);
  await draw(page, "strong");
  await stop(page, "12");
  await count(page, 1);
  await stop(page, "3");
  await expect(page.locator("#gifts [data-arrived]").first()).toBeVisible();
  await count(page, 2);
  await page.clock.runFor(1000);
  await page.keyboard.press("b");
  await expect(page.locator("#bonusResult")).toBeVisible();
  await count(page, 2);
  await draw(page, "miss");
  await passEntryTitle(page);
  await stop(page);
  await count(page, 2);
  await draw(page, "chance");
  await stop(page);
  await count(page, 3);
});

test("ミュート・効果音ゼロを解除しても入賞音をあとから鳴らさない", async ({
  page,
}) => {
  await page.click("#sound");
  await draw(page, "chance");
  await stop(page);
  await page.click("#sound");
  await count(page, 0);
  await page.click("#menu");
  await page.fill("#fx", "0");
  await page.click("#ok");
  await draw(page, "strong");
  await stop(page);
  await page.click("#menu");
  await page.fill("#fx", "70");
  await page.click("#ok");
  await count(page, 0);
  await draw(page, "chance");
  await stop(page);
  await count(page, 1);
});

// Attach the probe before the first navigation. The six-game stories
// still reload and decode the bank at all four restore points.
const storyTest = test.extend({
  page: async ({ page }, use) => {
    await observeTakes(page);
    await use(page);
  },
});

for (const [phase, levels] of [
  ["intro", [1, 1]],
  ["main", [1, 2, 2]],
  ["st", [1, 2, 3, 3]],
  ["intro", [1, 2, 3, 4, 4]],
  ["main", [1, 2, 3, 4, 5, 5]],
  ["st", [1, 2, 3, 4, 5, 5]],
] as const) {
  storyTest(
    phase +
      "のST" +
      levels.length +
      "Gで各色1音、判定Gは決着音のみ。実入賞と復帰を区別する",
    async ({ page }) => {
      storyTest.slow(
        levels.length === 6,
        "6Gは3G目・虹・判定・精算後の4回を復元し、毎回全SEのデコードを確認する",
      );
      await readyTakes(page);
      const accents = async () =>
        (await playLog(page))
          .filter(({ key }) => key === "hotCut" || key === "buildUp")
          .map(({ key }) => key);
      const reverse = phase === "st";
      const total = levels.length;
      const peak = String(levels.at(-1));
      if (!reverse) await page.emulateMedia({ reducedMotion: "reduce" });
      await forceDetails(page, "hold", {
        phase,
        hold: "judge",
        story: "count",
        holdPeak: peak,
        holdCut: "none",
        holdTotal: String(total),
        holdLeft: String(total),
      });
      await page.keyboard.press("Space");
      await stop(page);
      await count(page, 0);
      let sounds = 0;
      for (const [i, level] of levels.entries()) {
        const turn = i + 1;
        const step = turn === total ? "final" : String(turn);
        const rainbow = level === 5 && turn !== total;
        const paying = turn === 2 || rainbow;
        if (paying) await forceNext(page, "chance");
        await page.keyboard.press("Space");
        if (reverse && turn === 1) {
          await page.clock.runFor(flowerUnlock - 1);
          await expect(page.locator(".spinning")).toHaveCount(0);
          await count(page, 0);
          await page.clock.runFor(1);
        }
        await expect(page.locator("#stStory")).toHaveAttribute(
          "data-step",
          step,
        );
        await expect(page.locator(".lcd")).toHaveAttribute(
          "data-st-level",
          String(level),
        );
        if (level !== levels[i - 1] && !rainbow) sounds++;
        const expected = rainbow
          ? ["hotCut"]
          : turn === total
            ? ["buildUp"]
            : [];
        expect(await accents()).toEqual(expected);
        await count(page, sounds);
        // Resume once before any stop and once after two stops. In either
        // case the lever sound belongs to the original, already settled input.
        const early = rainbow && phase === "main";
        if (!early) await stop(page, "12");
        await count(page, sounds);
        if (turn === 3 || level === 5) {
          await page.click("#menu");
          await page.click("#ok");
          expect(await accents()).toEqual(expected);
          await count(page, sounds);
          await page.reload();
          await readyTakes(page);
          expect(await accents()).toEqual([]);
          await expect(page.locator(".spinning")).toHaveCount(early ? 3 : 1);
          await expect(page.locator("#stStory")).toHaveAttribute(
            "data-step",
            step,
          );
          await expect(page.locator(".lcd")).toHaveAttribute(
            "data-st-level",
            String(level),
          );
          await count(page, 0);
          sounds = 0;
        }
        if (early) {
          await stop(page, "12");
          await count(page, 0);
          expect(await accents()).toEqual([]);
        }
        await stop(page, "3");
        // A real paying line is a separate cue from the earlier rise at the lever.
        if (paying) {
          const paid = await page.evaluate(
            () => JSON.parse(localStorage.getItem("melslot.v2")!).s.pay,
          );
          expect(paid).toBe(1);
          sounds++;
        }
        await count(page, sounds);
        if (level === 5) expect(await accents()).toEqual([]);
      }
      await expect(page.locator("#stStory")).toHaveAttribute(
        "data-step",
        "suspense",
      );
      await expect(page.locator(".lcd")).toHaveAttribute("data-st-level", peak);
      await count(page, sounds);
      await page.reload();
      await readyTakes(page);
      await expect(page.locator(".lcd")).toHaveAttribute("data-st-level", peak);
      expect(await accents()).toEqual([]);
      await count(page, 0);
    },
  );
}
