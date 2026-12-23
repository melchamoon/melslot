import { playAdditionSound, playSample } from "./audio.ts";
import { stopCabinetSamples } from "./effects.ts";
import { driveResult } from "./engine/results.ts";
import { driveGainCue } from "./engine/sound-cues.ts";
import type { GameState, SceneHold, Spin } from "./engine/types.ts";
import { winCues, type Outgoing } from "./win-cues.ts";

export function playDriveResultSound(s: GameState) {
  if (!s.resultBet || !driveResult(s)) return false;
  stopCabinetSamples();
  playSample("overlayResultRainbowB");
  return true;
}

// A SKY stage plays every third stop itself, on the beat of its own song.
export function playSettledCues(
  s: GameState,
  spin: Spin,
  before: SceneHold | undefined,
  outgoing: Outgoing,
) {
  if (s.amount || s.amountResult) return;
  const addition = driveGainCue(s, spin);
  if (addition) playAdditionSound(addition);
  for (const [cue, after] of winCues(s, spin, before, outgoing))
    playSample(cue, after);
}
