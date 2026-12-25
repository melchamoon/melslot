import { giftInterval } from "../engine/live-points.ts";

/** One run of the ring, timed in ms from the moment the award arrives. */
export interface Sweep {
  /** Where the ring stands before, always short of a full turn. */
  from: number;
  gain: number;
  span: number;
  /** When each turn is complete. Its chest jumps out in that moment. */
  turns: readonly number[];
  /** The run ends on a full turn. */
  flush: boolean;
}

// The ring comes to rest on its remainder, but rushes into a full turn.
const ease = (time: number, flush: boolean) =>
  flush ? time ** 1.5 : 1 - (1 - time) ** 2.2;
const easeTime = (way: number, flush: boolean) =>
  flush ? way ** (1 / 1.5) : 1 - (1 - way) ** (1 / 2.2);

/** Runs through every full turn without a stop, however large the gain is. */
export function planSweep(points: number, gain: number): Sweep {
  const from = points % giftInterval;
  const total = from + gain;
  const flush = total % giftInterval === 0;
  const span = Math.round(
    (240 + 260 * Math.log1p(gain / 40)) * (flush ? 0.75 : 1),
  );
  const turns: number[] = [];
  for (let edge = giftInterval; edge <= total; edge += giftInterval)
    turns.push(Math.round(span * easeTime((edge - from) / gain, flush)));
  return { from, gain, span, turns, flush };
}

export function sweepAt(sweep: Sweep, age: number) {
  const { from, gain, span, flush } = sweep;
  if (age >= span)
    return {
      value: (from + gain) % giftInterval,
      turns: sweep.turns.length,
      running: false,
    };
  const turns = sweep.turns.filter((at) => age >= at).length;
  const way = from + gain * ease(Math.max(0, age) / span, flush);
  return {
    value: Math.min(giftInterval, Math.max(0, way - turns * giftInterval)),
    turns,
    running: age > 0,
  };
}
