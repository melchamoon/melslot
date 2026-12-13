import type { GameState, SceneHold, Spin } from "./engine/types.ts";
import { pointGain } from "./point-gain.ts";

// Group punctuation with its preceding digit. The real number is present in
// the very first frame. Only its relief and the reflection travel in time.
export function payoutSteps(paid: number) {
  const text = paid.toLocaleString("ja-JP");
  const digits = text.match(/\d,?/g) ?? [];
  const places = digits.length + (text.length - digits.length) * 0.5;
  const strength =
    paid === 0 ? "quiet" : paid < 100 ? "single" : paid < 300 ? "band" : "hall";
  return { text, digits, places, strength };
}

// The bar begins 2cqw from the left edge, and ends at 98cqw. The right edge
// of the flying number starts at 95.5cqw. Both coordinates are LCD-relative.
export function rewardStep(s: GameState, before: SceneHold, spin: Spin) {
  const value = pointGain(before, spin, s);
  if (value <= 0 || !before.readout) return undefined;
  const from = before.readout.points;
  const total = Math.min(1000, from + value);
  const earned = Math.floor(total / 100);
  // Only the unopened boxes delivered on this stop get a new lamp. A
  // middle cherry can fill the meter without awarding ten new boxes.
  const count = Math.min(
    s.boxes.length,
    spin.points?.gifts.length ?? 0,
    earned - Math.floor(from / 100),
  );
  const lamps = Array.from({ length: count }, (_, i) => earned - count + i);
  const pulse =
    total === 1000
      ? "full"
      : value >= 100
        ? "large"
        : value >= 30
          ? "medium"
          : "small";
  const landing = (96 * total) / 1000;
  return { value, pulse, lamps, travel: landing - 93.5, landing };
}
