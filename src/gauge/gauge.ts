// Keeps the speaker ring in motion while the meter is on the glass.
import { $, element } from "../dom.ts";
import {
  giftCount,
  giftInterval,
  livePointLimit,
} from "../engine/live-points.ts";
import type { GameState } from "../engine/types.ts";
import { lean } from "../pace.ts";
import { prepareFire } from "./fire.ts";
import {
  looks,
  type LookName,
  paintGauge,
  paintRise,
  type Picture,
} from "./paint.ts";
import { type Sweep, sweepAt } from "./sweep.ts";

type Stage = GameState["accel"];
interface Run {
  sweep: Sweep;
  /** On the clock of the page, when the award arrives. */
  start: number;
  /** Points before the award. */
  from: number;
  /** The last turn fills the whole gauge. */
  full: boolean;
  /** 1 for an award from the centre of the glass, less for a small one. */
  force: number;
  step: (value: number, turns: number, running: boolean) => void;
}

const canvas = element(HTMLCanvasElement, "#points > canvas");
const context = canvas.getContext("2d");
const cabinet = element("main");
const panel = $("panel");
const lessMotion = matchMedia("(prefers-reduced-motion: reduce)");
/** The canvas in cqw. It leaves room for the flames and the light of a turn. */
const width = 44;
const height = 32;
const centre = [37, 25.25] as const;
/** The light of the last turn fades out in this time after a run. */
export const afterglow = 460;
const blend = 340;
const rise = 520;

const named: LookName[] = ["blue", "flame", "gold"];
let shown: { points: number; stage: Stage } = { points: 0, stage: 0 };
let beat = () => 0;
let run: Run | undefined;
let room = 0;
let request = 0;
let painted = -Infinity;
let still = "";
let last: Picture | undefined;
let change: { from: Picture; since: number; up: boolean } | undefined;
let overlay: HTMLCanvasElement | undefined;

/** Auto play and reduced motion show each total at once, without a run. */
export const moves = () =>
  !cabinet.hasAttribute("data-calm") && !lessMotion.matches;

function pictureAt(now: number): Picture {
  const age = run ? now - run.start : 0;
  const step = run && sweepAt(run.sweep, age);
  const points = run?.from ?? shown.points;
  const turns = step?.turns ?? 0;
  const full = run
    ? run.full && turns === run.sweep.turns.length
    : points >= livePointLimit;
  const value = step?.value ?? points % giftInterval;
  return {
    look: full ? "gold" : named[shown.stage],
    value: full ? 100 : (value * 100) / giftInterval,
    full,
    opened: giftCount(points) + turns,
    clock: now / 1000,
    beat: beat(),
    run: run && { sweep: run.sweep, age, force: run.force },
  };
}

function fit(target: HTMLCanvasElement) {
  const density = Math.min(lean() ? 1.5 : 2.5, devicePixelRatio);
  const across = Math.round(room * density);
  if (target.width !== across) {
    target.width = across;
    target.height = Math.round((across * height) / width);
  }
}
function put(c: CanvasRenderingContext2D) {
  const unit = c.canvas.width / width;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, c.canvas.width, c.canvas.height);
  c.setTransform(unit, 0, 0, unit, centre[0] * unit, centre[1] * unit);
}
function paint(now: number, picture: Picture) {
  if (!context) return;
  painted = now;
  fit(canvas);
  put(context);
  const age = change ? now - change.since : Infinity;
  if (change && age < blend) {
    // The colours blend. A jump of the total stays in the old picture.
    const { from } = change;
    paintGauge(
      context,
      from.full === picture.full
        ? { ...picture, look: from.look }
        : { ...from, clock: picture.clock, beat: picture.beat, run: undefined },
    );
    overlay ??= document.createElement("canvas");
    fit(overlay);
    const c = overlay.getContext("2d");
    if (c) {
      put(c);
      paintGauge(c, picture);
      const u = age / blend;
      context.save();
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.globalAlpha = u * u * (3 - 2 * u);
      context.drawImage(overlay, 0, 0);
      context.restore();
    }
  } else paintGauge(context, picture);
  if (change?.up) paintRise(context, picture.look, age);
  if (age >= rise) change = undefined;
}

function frame(now: number) {
  request = 0;
  if (!room || document.hidden || panel.open || !moves()) return;
  request = requestAnimationFrame(frame);
  const busy = run ?? change;
  // The idle ring needs only half the frames.
  if (!busy && now - painted < (lean() ? 48 : 30)) return;
  const picture = pictureAt(now);
  if (last && last.look !== picture.look)
    change = {
      from: last,
      since: now,
      up: looks[picture.look].rank > looks[last.look].rank,
    };
  last = picture;
  paint(now, picture);
  if (!run || now < run.start) return;
  const { sweep, start, step } = run;
  const { value, turns, running } = sweepAt(sweep, now - start);
  if (now - start > sweep.span + afterglow) run = undefined;
  step(value, turns, running);
}
function wake() {
  if (!room) return;
  if (moves()) {
    still = "";
    if (!request) request = requestAnimationFrame(frame);
    return;
  }
  run = undefined;
  const picture = pictureAt(0);
  const next = [picture.look, picture.value, picture.opened, room].join();
  if (next === still) return;
  still = next;
  change = undefined;
  last = picture;
  paint(0, { ...picture, clock: 5, beat: 0.5, run: undefined });
}
new ResizeObserver(([{ contentRect }]) => {
  const returned = !room;
  room = contentRect.width;
  still = "";
  if (!room) return;
  if (returned) {
    // A new scene opens with its own colour, never with a change.
    last = change = undefined;
    prepareFire();
  }
  // The page is about to be painted, so the ring must not come a frame late.
  if (moves()) paint(performance.now(), pictureAt(performance.now()));
  wake();
}).observe(canvas);
document.addEventListener("visibilitychange", wake);
panel.addEventListener("toggle", wake);
lessMotion.addEventListener("change", wake);

/** Shows a total at rest. A run on its way there goes on. */
export function showGauge(
  next: { points: number; stage: Stage },
  music: () => number,
) {
  shown = next;
  beat = music;
  wake();
}
export function runGauge(next: Run) {
  run = next;
  wake();
}
export function stopGauge() {
  run = undefined;
}
