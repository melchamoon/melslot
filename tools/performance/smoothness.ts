/** Judges a play on a slow graphics chip: how it moved and how it looked. */
import { pictureEffort } from "./analyze.ts";
import type { Sampled } from "./capture.ts";
import {
  assemblyTime,
  median,
  type Phone,
  phoneTime,
  refresh,
} from "./device.ts";
import type { Look, Played, PressCost } from "./slow-gpu.ts";

/** What each press costs, in work that is the same on every chip. */
export function costsByPress({ presses, frames, drawings }: Sampled) {
  return presses.slice(0, -1).map(({ action, at }, i): PressCost => {
    const during = (one: { at: number }) =>
      one.at >= at && one.at < presses[i + 1].at;
    const screens = frames.filter(during).map((one) => one.screens);
    const pictures = drawings
      .flatMap((all, moment) => all.map((one) => ({ ...one, moment })))
      .filter(during)
      .flatMap(({ moment, place, drawn, ...one }) => {
        const effort = pictureEffort(one);
        return effort === undefined
          ? []
          : [{ moment, since: one.at - at, place, drawn, effort }];
      })
      .toSorted((a, b) => a.since - b.since);
    return {
      action,
      screens: screens.length ? median(screens) : undefined,
      pictures,
    };
  });
}

export interface Smoothness {
  seconds: number;
  /** Different pictures on the screen in a second, on average. */
  fps: number;
  /** The same in the slowest second. */
  slowest: number;
  /** The longest time that one picture stayed, in ms. */
  longest: number;
  /** Shares of the refreshes that were lost to the chip and to the page. */
  chip: number;
  page: number;
}
/** Counts the pictures that reach the screen between two moments. */
export function smoothness(
  { shown, missed }: Pick<Played, "shown" | "missed">,
  [from, to]: readonly [number, number],
  step = refresh,
): Smoothness {
  const during = (at: number) => at >= from && at < to;
  const seen: number[] = [];
  for (const [at, done] of shown.filter(([begun]) => during(begun))) {
    // A picture comes with the first refresh after the chip has it done.
    const turn = at + Math.max(1, Math.ceil((done - at) / step - 0.1)) * step;
    // Two that come with the same one are one to the eye.
    if (seen.length && turn - seen[seen.length - 1] < step / 2) continue;
    seen.push(turn);
  }
  const seconds = (to - from) / 1000;
  const expected = (to - from) / step;
  const late = missed.filter(during).length;
  const window = 1000;
  let slowest = Infinity;
  for (let at = from; at + window <= to; at += window / 4)
    slowest = Math.min(
      slowest,
      seen.filter((one) => one >= at && one < at + window).length,
    );
  const fps = seen.length / seconds;
  return {
    seconds,
    fps,
    slowest: Number.isFinite(slowest) ? slowest : fps,
    longest: Math.max(
      0,
      ...seen.map((at, i) => (i ? at - seen[i - 1] : at - from)),
    ),
    chip: late / expected,
    page: Math.max(0, expected - seen.length - late) / expected,
  };
}

export interface Changes {
  down: number;
  up: number;
  /** Turns from getting worse to getting better or back. */
  turns: number;
  /** Share of the pictures that were as sharp as they can be. */
  sharp: number;
  /** The lowest and the last density. */
  least: number;
  final: number;
}
/** Follows the quality of the titles or of the stages in the sky. */
export function changes(
  looks: readonly Look[],
  kind: Look["kind"],
): Changes | undefined {
  const own = looks.filter((one) => one.kind === kind);
  if (!own.length) return undefined;
  const best = Math.max(...own.map(({ density }) => density));
  const total = own.reduce((sum, { pictures }) => sum + pictures, 0);
  const steps = own
    .slice(1)
    .map(({ density }, i) => Math.sign(density - own[i].density));
  return {
    down: steps.filter((one) => one < 0).length,
    up: steps.filter((one) => one > 0).length,
    turns: steps.filter((one, i) => i && one !== steps[i - 1]).length,
    sharp:
      own
        .filter(({ density }) => density > best * 0.98)
        .reduce((sum, { pictures }) => sum + pictures, 0) / total,
    least: Math.min(...own.map(({ density }) => density)),
    final: own[own.length - 1].density,
  };
}

/**
 * Milliseconds the chip of a phone takes for one picture, for the canvases and
 * for the page around them, at the heaviest point of a scene. A point is the
 * middle of three moments in a row, since one alone may be a slip of the clock.
 */
export function heaviest(costs: readonly PressCost[], phone: Phone) {
  const loads = costs.flatMap(({ screens = 0, pictures }) => {
    const page = assemblyTime(screens, phone);
    const moments = [...new Set(pictures.map(({ moment }) => moment))].map(
      (moment) =>
        pictures
          .filter((one) => one.moment === moment)
          .reduce((sum, { effort }) => sum + phoneTime(effort, phone), 0),
    );
    const points = moments
      .slice(0, Math.max(1, moments.length - 2))
      .map((_, i) => median(moments.slice(i, i + 3)));
    return { canvas: Math.max(0, ...points), page };
  });
  return loads.toSorted((a, b) => b.canvas + b.page - a.canvas - a.page).at(0);
}
