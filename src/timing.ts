import type { Instrument } from "./engine/types.ts";
// Each reel follows a repeating four-beat pattern. Timing never blocks a stop.
const grooves = {
  drum: [
    [0, 1.5, 2, 3.5],
    [1, 3],
    [0.5, 1.5, 2.5, 3.5],
  ],
  guitar: [
    [0, 2],
    [0.75, 1.5, 2.75, 3.5],
    [1, 2.5, 3],
  ],
};
export function nearest(part: Instrument, reel: number, beat: number) {
  const inBar = beat - 4 * Math.floor(beat / 4);
  let best = 4;
  for (const pos of grooves[part][reel]) {
    let delta = pos - inBar;
    if (delta > 2) delta -= 4;
    else if (delta < -2) delta += 4;
    if (Math.abs(delta) < Math.abs(best)) best = delta;
  }
  return best;
}
export function timingRange(n: number) {
  return Number.isInteger(n) && Math.abs(n) <= 250 ? n : 0;
}

// Count in for 4 beats, then accept one tap per click. The median limits
// the influence of a single stray tap. Reject a scattered take outright.
export const clickPeriod = 600,
  checkBeats = 8;
export function hearTap(taps: Map<number, number>, ms: number) {
  const beat = Math.round(ms / clickPeriod);
  const dt = ms - beat * clickPeriod;
  if (
    beat < 0 ||
    beat >= checkBeats ||
    !Number.isFinite(dt) ||
    Math.abs(dt) > 250 ||
    taps.has(beat)
  )
    return false;
  taps.set(beat, dt);
  return true;
}
function median(sorted: number[]) {
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}
export function estimate(taps: Map<number, number>) {
  const values = [...taps.values()].sort((a, b) => a - b);
  if (values.length < 5) return undefined;
  const center = median(values);
  const spread = median(
    values.map((x) => Math.abs(x - center)).sort((a, b) => a - b),
  );
  if (spread > 55) return undefined;
  return { offset: Math.round(center / 5) * 5, spread: Math.round(spread) };
}
