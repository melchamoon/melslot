import { chime, playAdditionSound, playSample } from "./audio.ts";
import { stopCabinetSamples } from "./effects.ts";
import { driveResult } from "./engine/results.ts";
import { displayedScene } from "./scene-view.ts";
import {
  driveGainCue,
  payoutCue,
  practiceCue,
  victoryCue,
} from "./engine/sound-cues.ts";
import type { GameState, SceneHold, Spin } from "./engine/types.ts";

export function playDriveResultSound(s: GameState) {
  if (!s.resultBet || !driveResult(s)) return false;
  stopCabinetSamples();
  playSample("overlayResultRainbowB");
  return true;
}

// The payout and result sounds of a settled game, after its clip has been
// chosen. A clip or a drive gain already covers the replay chime.
export function playSettledCues(
  s: GameState,
  spin: Spin,
  before: SceneHold | undefined,
  clip: string,
) {
  const addition = driveGainCue(s, spin);
  if (addition) playAdditionSound(addition);
  const cue = payoutCue(s, spin);
  if (cue === "replay") {
    if (!clip && !addition) chime(cue);
  } else if (cue) playSample(cue);
  if (s.amountResult?.last === 0) playSample("hotCut");
  // The practice invitation shares one power-up with a session-symbol win.
  if (displayedScene(s).practiceNext && cue !== "session")
    playSample("session");
  const upgrade = practiceCue(s, before?.cue);
  if (upgrade) playSample(upgrade);
  const victory = victoryCue(s, spin);
  if (victory) playSample(victory);
}
