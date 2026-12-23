import { aimReel } from "./aim-reel.ts";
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
  samples: { key: string; offset: number; leading: number }[];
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
      const key = window.takes.name(data);
      if (
        data &&
        !node.loop &&
        (key === "session" || key === "strongSession")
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
        log.samples.push({
          key,
          offset,
          leading: first / data.sampleRate - offset,
        });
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
  for (const { key, offset, leading } of samples) {
    // The strong cue attacks from its first sample. Nothing to skip.
    if (key === "strongSession") continue;
    expect(offset).toBeGreaterThan(0);
    expect(offset).toBeLessThan(0.1);
    expect(leading).toBeCloseTo(0.001, 4);
  }
}
test.beforeEach(async ({ page }) => {
  await observeTakes(page);
  await page.addInitScript(monitor);
  const epoch = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: epoch });
  await page.clock.pauseAt(epoch + 60_000);
  await page.goto("/");
  await readyTakes(page);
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
  expect((await read(page)).samples.map(({ key }) => key)).toEqual([
    "session",
    "strongSession",
  ]);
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
  for (const flag of [
    "cherry",
    "melon",
    "replay",
    "bell",
    "miss",
    "middleCherry",
  ]) {
    await draw(page, flag);
    for (const reel of [0, 1, 2]) await aimReel(page, reel);
    await count(page, 0);
    if (["cherry", "melon", "middleCherry"].includes(flag)) {
      const save = await page.evaluate(
        () => JSON.parse(window.testSave.getItem("melslot.v3")!).s,
      );
      expect(save).toMatchObject({
        lastRole: flag,
        pay: flag === "middleCherry" ? 15 : flag === "melon" ? 5 : 2,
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

test("ボーナス残り枚数が少なくても第3停止で入賞音が鳴り、MAX BETでは繰り返さない", async ({
  page,
}) => {
  // A decided seven keeps its full amount until its first paid game.
  const s = enterBonus(initial(), "bonus");
  expect(start(s, "common", () => 0.98)).toBe(true);
  for (const i of [0, 1, 2]) expect(land(s, i)).toBe(true);
  s.left = 2;
  // Keep the sound settings chosen so far. Replace only the game.
  await page.evaluate((state) => {
    const saved = JSON.parse(window.testSave.getItem("melslot.v3") ?? "{}");
    window.testSave.setItem(
      "melslot.v3",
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
  await expect(page.locator("#giftReveal .chest").first()).toBeVisible();
  await count(page, 2);
  await draw(page, "bell");
  for (let i = 0; i < 3; i++) await page.click("#lowerPanel");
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

test("必殺技のタイトルと通常カットインはそれぞれ一度だけ鳴らし復元は無音", async ({
  page,
}) => {
  await readyTakes(page);
  await forceDetails(page, "hold", {
    phase: "main",
    hold: "judge",
    move: "1",
    cutIn: "normal",
    holdTotal: "2",
  });
  await page.keyboard.press("Space");
  await stop(page);
  await forceNext(page, "miss");
  await page.keyboard.press("Space");
  await page.clock.runFor(flowerUnlock);
  await count(page, 0);
  await stop(page);
  await forceNext(page, "miss");
  await page.keyboard.press("Space");
  const cues = async () =>
    (await playLog(page))
      .filter((t) =>
        [
          "rapidStop",
          "moveTitle",
          "hotCut",
          "buildUp",
          "normalCut",
          "bonusTitle",
        ].includes(t.key),
      )
      .map((t) => t.key);
  expect(await cues()).toEqual(["rapidStop"]);
  await page.clock.runFor(480);
  expect(await cues()).toEqual(["rapidStop", "moveTitle"]);
  await page.reload();
  await readyTakes(page);
  expect(await cues()).toEqual([]);
  await expect(page.locator("#stStory .st-last-cut")).toHaveCount(0);
  await stop(page, "1");
  expect(await cues()).toEqual(["normalCut"]);
  await expect(
    page.locator('#stStory .st-last-cut[data-cut="normal"][data-face="drum"]'),
  ).toBeVisible();
  await stop(page, "2");
  await page.reload();
  await readyTakes(page);
  expect(await cues()).toEqual([]);
  await stop(page, "3");
  expect(await cues()).toEqual(["bonusTitle"]);
  await expect(page.locator("#stStory")).toHaveAttribute(
    "data-step",
    "suspense",
  );
});

for (const move of ["1", "6"]) {
  test(
    "初回と復活のカットインでそれぞれ専用音を一度だけ鳴らす 初回技" + move,
    async ({ page }) => {
      await readyTakes(page);
      await forceDetails(page, "hold", {
        phase: "main",
        hold: "overturn",
        move,
        cutIn: "red",
        holdTotal: move === "6" ? "4" : "2",
        holdLeft: "1",
      });
      await page.keyboard.press("Space");
      await stop(page);
      const cues = async () =>
        (await playLog(page))
          .filter((t) =>
            [
              "moveTitle",
              "normalCut",
              "hotCut",
              "rainbowCut",
              "overlayResultRainbowA",
              "buildUp",
              "revivalTitle",
              "reveal",
            ].includes(t.key),
          )
          .map((t) => t.key);
      for (let i = 0; i < 3; i++) {
        await draw(page, "miss");
        await expect(page.locator("#stStory .st-last-cut")).toHaveCount(0);
        if (i === 2) {
          // The chime alone answers the lever, without the reversal sound.
          expect(await cues()).toEqual(["moveTitle", "hotCut", "revivalTitle"]);
        }
        await page.clock.runFor(i === 2 ? 1680 : 480);
        if (i !== 1) await expect(page.locator("#stStory > b")).not.toBeEmpty();
        if (i === 0) expect(await cues()).toEqual(["moveTitle"]);
        if (i === 2)
          expect(await cues()).toEqual([
            "moveTitle",
            "hotCut",
            "revivalTitle",
            "moveTitle",
            "overlayResultRainbowA",
          ]);
        await stop(page, "3");
        if (i !== 1)
          await expect(
            page.locator(
              `#stStory .st-last-cut[data-cut="${i === 2 ? "rainbow" : "red"}"]`,
            ),
          ).toBeVisible();
        if (i < 2) {
          expect(await cues()).toEqual(["moveTitle", "hotCut"]);
          await stop(page, "12");
        }
      }
      expect(await cues()).toEqual([
        "moveTitle",
        "hotCut",
        "revivalTitle",
        "moveTitle",
        "overlayResultRainbowA",
        "rainbowCut",
      ]);
      await stop(page, "1");
      expect(await cues()).toEqual([
        "moveTitle",
        "hotCut",
        "revivalTitle",
        "moveTitle",
        "overlayResultRainbowA",
        "rainbowCut",
      ]);
      await page.reload();
      await readyTakes(page);
      await expect(page.locator("#stStory .st-last-cut")).toHaveCount(0);
      expect(await cues()).toEqual([]);
      await stop(page, "2");
      expect(await cues()).toEqual([]);
    },
  );
}

test("初回カットインなしでは全停止で目元も専用音も出ない", async ({ page }) => {
  await readyTakes(page);
  await forceDetails(page, "hold", {
    phase: "main",
    hold: "judge",
    move: "1",
    cutIn: "none",
    holdTotal: "2",
    holdLeft: "1",
  });
  await page.keyboard.press("Space");
  await stop(page);
  await draw(page, "miss");
  await page.reload();
  await readyTakes(page);
  for (const key of "213") {
    await stop(page, key);
    await expect(page.locator("#stStory .st-last-cut")).toHaveCount(0);
  }
  expect(
    (await playLog(page)).filter((t) =>
      ["normalCut", "hotCut"].includes(t.key),
    ),
  ).toEqual([]);
  await expect(page.locator("#suspense")).toBeVisible();
});
