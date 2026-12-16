// The metadata bookends use the actual on-screen event, including the
// three different seven landings and every blue increment.
import assert from "node:assert/strict";
import { sevenApproach } from "../../../src/sample-bank.ts";
import { sevenHold, sevenLanding } from "../../../src/reveal-timing.ts";
import { driveEntryDuration, driveStrike } from "../../../src/guide-timing.ts";
import type { Controls } from "./plan.ts";
import type { Take } from "./take.ts";
import { pulseClock } from "./observe.ts";
import type { GameState, JudgeKind } from "../../../src/engine/types.ts";
import { musicPlan } from "../../../src/zone-music.ts";
const cueNames = {
  bonus: "赤7・BIG BONUS",
  double: "赤7ダブル・W BONUS",
  blue: "青7・SKY BONUS",
};
export const judgeRoll = { bonus: 0.95, double: 0.42, blue: 0.01 };
// Pick the music only when the accepted lever has drawn a seven.
// Do not restart it at the landing, any blue gain or the payout lever.
export function sevenChapter(s: GameState) {
  assert.equal(s.judge?.step, "seven");
  const kind = s.judge.kind;
  assert(kind && kind === s.bonusType);
  return [cueNames[kind], musicPlan(s).mode] as const;
}
export function liveJudge(
  { page, snapshot, tap, wait, play, setFlag, mark, effects }: Controls,
  state: Take,
) {
  async function choose(kind: JudgeKind) {
    const before = await snapshot();
    assert.equal(before.judge?.step, "ready");
    assert.equal(
      await page.locator("#lowerPanel").getAttribute("data-action"),
      "judge",
    );
    assert.equal(await page.locator("#judgeView .judge-art").count(), 0);
    await setFlag("", judgeRoll[kind]);
    const lever = await tap("#lowerPanel", 0);
    // Save every available 60 Hz frame across the 12 Hz payline pulses.
    // The preceding long blue reverse spin is still delivered at 30 fps.
    const expected = lever + sevenLanding[kind] / 1000;
    state.criticalFrom = expected - 0.12;
    state.criticalUntil = expected + sevenHold / 1000 + 0.28;
    const s = await snapshot();
    assert.equal(s.judge?.step, "seven");
    assert.equal(s.judge.kind, kind);
    assert(!s.spin && s.coins === before.coins && s.games === before.games);
    mark(...sevenChapter(s), lever);
    const frame = page.locator(".frame[data-reveal=seven]");
    await frame.waitFor({ state: "attached", timeout: 5200 });
    const shown = await page.evaluate(() => window.sevenLanded);
    assert(shown);
    assert(Math.abs(1000 * (shown - lever) - sevenLanding[kind]) < 280);
    assert.equal(await frame.getAttribute("data-seven"), kind);
    const lamps = await frame
      .locator(".reel.paid .hit-lit canvas")
      .evaluateAll((cells) =>
        cells.map((cell) => {
          const style = getComputedStyle(cell);
          return {
            name: style.animationName,
            period: parseFloat(style.animationDuration),
            repeats: style.animationIterationCount,
          };
        }),
      );
    assert.equal(lamps.length, kind === "double" ? 5 : 3);
    // The reveal clock removes the animation after the 2.5 s hold.
    for (const lamp of lamps) {
      assert.equal(lamp.name, "reelPulse");
      assert.equal(lamp.repeats, "infinite");
      assert(Math.abs(lamp.period - 1 / 12) < 0.00001);
    }
    effects.push(
      { key: sevenApproach[kind], time: lever, cap: shown - lever + 0.025 },
      { key: "reelStop", time: shown },
      { key: "jackpotHit", time: shown, trigger: "seven-landing" },
    );
    await frame.waitFor({ state: "detached" });
    await page
      .locator("#judgeView[data-step=seven]")
      .waitFor({ state: "visible" });
    const release = await page.evaluate(() => window.sevenReleased);
    assert(release && Math.abs((release - shown) * 1000 - sevenHold) < 260);
    await wait(1800);
    const clock = pulseClock(kind, shown, release, state.sampleTimes);
    state.evidence.push({
      kind: "seven-landing",
      result: kind,
      time: shown,
      release,
      lever,
      clock,
    });
    const award = page.locator("#judgeView[data-step=seven]");
    assert(!/PUSH|連打|長押し/.test(await award.innerText()));
    const artwork = award.locator(":scope > img.judge-art");
    assert.equal(await artwork.count(), 1);
    assert(await artwork.isVisible());
    const picture = await artwork.evaluate((el: HTMLImageElement) => [
      el.currentSrc.split("/").at(-1),
      el.naturalWidth,
      el.naturalHeight,
    ]);
    const name = kind === "bonus" ? "single" : kind;
    assert.deepEqual(picture, ["judge-" + name + ".jpg", 1344, 756]);
    console.log("decision image", kind, ...picture, s.left, "medals");
    if (kind === "double") assert.match(await award.innerText(), /200/);
    if (kind === "bonus") assert.equal(s.left, 100);
    else if (kind === "double") assert(s.left === 200 && !s.amount);
    return playAward(kind, play);
  }
  async function revealDrive() {
    const before = await snapshot();
    assert(before.judge?.drive && before.judge.step === "ready");
    const lever = await tap("#lowerPanel", 0);
    const s = await snapshot();
    assert(!s.spin && !s.judge && s.games === before.games);
    assert.equal(s.totalIn, before.totalIn);
    await page.locator("#driveEntry").waitFor({ state: "visible" });
    effects.push({ key: "sirenHigh", time: lever + driveStrike / 1000 });
    state.evidence.push({
      kind: "drive-entry",
      time: lever,
      strike: lever + driveStrike / 1000,
      release: lever + driveEntryDuration / 1000,
    });
    await page.locator("#driveEntry").waitFor({
      state: "detached",
      timeout: driveEntryDuration + 1500,
    });
    mark(
      "DUAL DRIVE・連続上乗せ",
      musicPlan(s).mode,
      lever + driveEntryDuration / 1000,
    );
    return s;
  }
  return { choose, revealDrive };
}
export async function playAward(kind: JudgeKind, play: Controls["play"]) {
  if (kind === "blue") await blue(play);
  const started = await play("bell", {
    rng: 0.83,
    pre: 2050,
    tick: 425,
    end: 1050,
    input: "buttons",
    launch: [cueNames[kind] + " 消化開始", null],
  });
  assert.equal(started.pay, 15);
  return started;
}
async function blue(play: Controls["play"]) {
  const rounds = [
    ["miss", 0.82, 50, "青7・第3停止で上乗せ"],
    ["bell", 0.66, 100],
    ["common", 0.19, 150],
    ["miss", 0.42, 200],
    ["miss", 0.42, 250],
    ["miss", 0.42, 300, "青7・6Gの上乗せ保証"],
    ["replay", 0.82, 400, "青7・リプレイで継続"],
    ["bell", 0.42, 400, "青7・枚数決定"],
  ] as const;
  for (const [index, [flag, rng, value, chapter]] of rounds.entries()) {
    const s = await play(flag, {
      rng,
      pre: index === 0 ? 1150 : 750,
      tick: 370,
      end: index === rounds.length - 1 ? 1650 : 690,
      input: "buttons",
      launch: chapter ? [chapter, null] : undefined,
    });
    assert.equal((s.amount ?? s.amountResult)?.value, value);
    if (index === rounds.length - 1) {
      assert.deepEqual(s.amountResult, { kind: "blue", value, last: 0 });
      assert.equal(s.left, value);
    }
  }
}
