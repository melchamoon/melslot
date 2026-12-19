import { giftCount, livePointLimit } from "./engine/live-points.ts";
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

export function rewardStep(s: GameState, before: SceneHold, spin: Spin) {
  const value = pointGain(before, spin, s);
  if (value <= 0 || !before.readout) return undefined;
  const from = before.readout.points;
  const total = Math.min(livePointLimit, from + value);

  // A direct fill can increase the balance without delivering any gifts.
  const count = Math.min(
    s.boxes.length,
    spin.points?.gifts.length ?? 0,
    giftCount(total) - giftCount(from),
  );
  const gifts = spin.points?.gifts.slice(0, count) ?? [];
  const pulse =
    total === livePointLimit
      ? "full"
      : value >= 100
        ? "large"
        : value >= 30
          ? "medium"
          : "small";
  return { value, pulse, gifts };
}
