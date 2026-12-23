import { chime, playAdditionSound, playSample } from "./audio.ts";
import { stopCabinetSamples } from "./effects.ts";
import { driveResult } from "./engine/results.ts";
import { displayedScene } from "./scene-view.ts";
import { driveGainCue, payoutCue, practiceCue } from "./engine/sound-cues.ts";
import type { GameState, SceneHold, Spin } from "./engine/types.ts";

export function playDriveResultSound(s: GameState) {
  if (!s.resultBet || !driveResult(s)) return false;
  stopCabinetSamples();
  playSample("overlayResultRainbowB");
  return true;
}

// A drive gain already covers the replay chime. A SKY stage plays every third
// stop itself, on the beat of its own song.
export function playSettledCues(
  s: GameState,
  spin: Spin,
  before: SceneHold | undefined,
) {
  if (s.amount || s.amountResult) return;
  if ((before?.mode === "cz" || before?.mode === "extra") && s.run)
    playSample("overlayIntroDHalf");
  const addition = driveGainCue(s, spin);
  if (addition) playAdditionSound(addition);
  const cue = payoutCue(s, spin);
  if (cue === "replay") {
    if (!addition) chime(cue);
  } else if (cue) playSample(cue);
  // The practice invitation shares one power-up with a session-symbol win.
  if (displayedScene(s).practiceNext && cue !== "session")
    playSample("session");
  const upgrade = practiceCue(s, before?.cue);
  if (upgrade) playSample(upgrade);
}
