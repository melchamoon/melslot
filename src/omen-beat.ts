import { playAt, strike } from "./sky/sound.ts";

// The rhythm that the two can no longer hold back. Every game and the second
// stop add one more drum of the stage to the press, and all of them grow.
const kit = ["kick", "clap", "tomLow", "tomMid"] as const;

export function strikeBeat(turn: number, stops: number) {
  const gain = 0.4 + 0.15 * turn;
  for (const cue of kit.slice(0, turn + Number(stops > 1)))
    strike(cue, { gain });
  // The lever beats like a heart, twice.
  if (!stops) playAt("kick", performance.now() + 190, { gain: gain * 0.7 });
}
