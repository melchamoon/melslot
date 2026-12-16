import type { Page } from "@playwright/test";
import assert from "node:assert/strict";
import { guideDuration, reelFlashDuration } from "../../../src/guide-timing.ts";
import { reverseMoves } from "../../../src/reveal-timing.ts";

// This runs in the isolated page. Use the CDP wall clock so post-production
// can place actual lever and stop events even on a slower rendering machine.
interface Witness {
  ticks: number;
  hidden: number;
  visible: boolean;
  worst: number;
}
export interface Guide {
  kind: string;
  time: number;
  landed: number;
  end: number;
  dimmed: number;
  release: number;
  flowers: number;
  stoppable: number;
  spinning: number;
  points?: string | null;
  viewport?: number[];
  cells?: (string | number | undefined)[][];
  clock?: ReturnType<typeof pulseClock>;
  engraving?: {
    rect: number[];
    duration: number;
    iterations: number;
    isolated: boolean;
  };
  engravingClock?: ReturnType<typeof pulseClock>;
}
declare global {
  interface Window {
    shotTap: number;
    shotLog: Partial<Guide>[];
    sevenLanded: number | null;
    sevenReleased: number | null;
    cameraWitness: Witness;
    playguideAudioContexts: number;
  }
}

export function observe() {
  const wall = () => (performance.timeOrigin + performance.now()) / 1000;
  window.shotLog = [];
  window.shotTap = 0;

  window.sevenLanded = null;
  window.sevenReleased = null;

  document.addEventListener(
    "click",
    () => {
      window.shotTap = wall();
    },
    true,
  );
  const container = document.querySelector<HTMLElement>(".frame")!;
  let current: Partial<Guide> | undefined;
  const observer = new MutationObserver(() => {
    const state = container.dataset.reveal;
    const guide = document.querySelector<HTMLElement>(".light-guide");
    if (state === "seven" && !window.sevenLanded) window.sevenLanded = wall();
    if (!state && window.sevenLanded && !window.sevenReleased)
      window.sevenReleased = wall();
    if (!current && state === "align" && guide) {
      current = { time: wall(), kind: guide.dataset.tone };
      window.shotLog.push(current);
    }
    if (!current) return;
    if (!current.landed && state === "session") {
      current.landed = wall();
      // At landing the glass is at its natural scale. Save its position
      // in video pixels so the editor can inspect the actual encoded linework.
      const ink = guide?.querySelector<HTMLElement>(
        ":scope > .guide-engraving",
      );
      if (ink && guide) {
        const style = getComputedStyle(ink);
        const rect = ink.getBoundingClientRect();
        current.engraving = {
          rect: [rect.x, rect.y, rect.width, rect.height].map(
            (x) => x * devicePixelRatio,
          ),
          duration: parseFloat(style.animationDuration),
          iterations: Number(style.animationIterationCount),
          isolated:
            style.animationName === "guide-filament" &&
            ["prism", "core", "current"].every((name) =>
              ink.querySelector(".guide-" + name),
            ) &&
            !!guide.querySelector(":scope > .guide-shade") &&
            !!guide.querySelector(":scope > .guide-burst") &&
            !guide
              .getAnimations()
              .some((a) => Number(a.effect?.getTiming().duration) <= 100),
        };
      }
      current.cells = [
        ...container.querySelectorAll<HTMLElement>(
          '.reel .cell.hit-lit[data-symbol="7"],.reel .cell[data-symbol="0"]:is(:first-child,:nth-child(3))',
        ),
      ].map((cell) => {
        const r = cell.getBoundingClientRect();
        const style = getComputedStyle(cell.querySelector("canvas")!);
        return [
          cell.dataset.symbol,
          r.left,
          r.top,
          r.width,
          r.height,
          style.animationName,
          style.animationDuration,
          style.animationIterationCount,
        ];
      });
      current.viewport = [innerWidth, innerHeight, devicePixelRatio];
      current.flowers = document.querySelectorAll(".reel.paid .hit-lit").length;
      current.stoppable = document.querySelectorAll(
        ".stops button:enabled",
      ).length;
    }
    if (!guide && !current.dimmed) current.dimmed = wall();
    if (current.landed && !current.release && state === "release")
      current.release = wall();
    if (current.landed && !state && !guide) {
      current.end = wall();
      current.points = document.querySelector("#points b")?.textContent;
      current.spinning = document.querySelectorAll(".spinning").length;
      current = undefined;
    }
  });
  observer.observe(document.querySelector("main")!, {
    attributes: true,
    attributeFilter: ["data-reveal"],
    childList: true,
    subtree: true,
  });
}
export function checkEngraving(art: Guide["engraving"]) {
  assert(art?.isolated, "Only the engraved artwork should pulse");
  assert(Math.abs(art.duration - 1 / 15) < 0.000001, "Expected 15 Hz line art");
  assert.equal(art.iterations, (guideDuration / 1000) * 15);
}

// Every starting position reaches the same final downbeat.
export function flowerTime(tone: string) {
  const cue =
    tone === "silver" ? "chance" : tone === "cyan" ? "session" : "bonus";
  return (
    Math.max(...reverseMoves([0, 0, 0], cue).map((m) => m.duration)) / 1000
  );
}

export async function readGuide(
  page: Page,
  lever: number,
  tone: string,
  index: number,
  samples: number[],
) {
  const log = await page.evaluate(() => window.shotLog);
  assert.equal(log.length, index + 1);
  const event = log.at(-1);
  assert(
    event &&
      event.time &&
      event.landed &&
      event.release &&
      event.dimmed &&
      event.end,
    "Incomplete reveal",
  );
  const { time, kind, landed, end, flowers, stoppable, spinning } = event;
  const near = (t: number, target: number, margin: number) =>
    assert(
      Math.abs(t - target) <= margin,
      JSON.stringify({ event, lever, target }),
    );
  assert.equal(kind, tone);
  near(time - lever, 0, 0.15);
  near(landed - time, flowerTime(tone), 0.265);
  near(event.dimmed - time, guideDuration / 1000, 0.245);
  near(event.release - landed, reelFlashDuration / 1000, 0.2);
  near(end - event.release, 0.13, 0.16);
  assert.equal(flowers, 3);
  assert.equal(stoppable, 0);
  assert.equal(spinning, 3);
  const complete: Guide = {
    ...event,
    kind,
    time,
    landed,
    end,
    flowers,
    stoppable,
    spinning,
    release: event.release,
    dimmed: event.dimmed,
  };
  checkEngraving(event.engraving);
  complete.engravingClock = pulseClock(
    kind + " glass",
    time,
    event.dimmed,
    samples,
  );
  complete.clock = pulseClock(kind, landed, event.release, samples);
  return complete;
}

// DevTools may stop sending frames for up to 250ms if the current damage
// rect differs from the region elected by Chromium's AnimatedContentSampler.
// Keep a full-screen damage rect with two 6 x 3 CSS px witness marks.
// These are entirely outside the rounded cabinet, stripped on encode.
export function syncCorners() {
  const marks = ["top:0;left:0", "bottom:0;right:0"].map((corner) => {
    const marker = document.createElement("span");
    marker.setAttribute("aria-hidden", "true");
    marker.style.cssText = [
      corner,
      "position:fixed;z-index:2147483647;pointer-events:none",
      "contain:paint;width:6px;height:3px",
    ].join(";");
    document.body.appendChild(marker);
    return marker;
  });
  const live = () =>
    document.visibilityState === "visible" && document.hasFocus();
  const record: Witness = (window.cameraWitness = {
    hidden: 0,
    ticks: 0,
    visible: live(),
    worst: 0,
  });
  document.addEventListener("visibilitychange", () => {
    if (!live()) record.hidden++;
  });
  let last = 0;
  function tick(now: number) {
    if (last) record.worst = Math.max(record.worst, Math.round(now - last));
    last = now;
    const bg = ++record.ticks % 2 ? "rgb(90,17,13)" : "rgb(192,190,211)";
    for (const m of marks) m.style.backgroundColor = bg;
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
  return live();
}

export function pulseClock(
  kind: string,
  hit: number,
  ending: number,
  raw: number[],
) {
  const moments = raw.filter((t) => hit <= t && t <= ending);
  const frames = [hit, ...moments, ending];
  const intervals = frames
    .slice(1)
    .map((t, i) => Math.round((t - frames[i]) * 1000));
  const rate = {
    frames: moments.length,
    elapsedMs: Math.round(1000 * (ending - hit)),
    maxGapMs: Math.max(...intervals),
    missedBeats: intervals.filter((x) => x >= 80).length,
  };
  console.log("Frame clock", kind, JSON.stringify(rate));
  return rate;
}
