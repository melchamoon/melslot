import { chime, playAdditionSound, playSample } from "./audio.ts";
import { drivePlays } from "./drive.ts";
import { driveGainCue } from "./engine/sound-cues.ts";
import type { GameState, SceneHold, Spin } from "./engine/types.ts";
import { winCues, type Outgoing } from "./win-cues.ts";

// A stage in the sky plays every third stop itself, on the beat of its own
// song. So does DUAL BONUS for the notes that it adds, except during AUTO.
export function playSettledCues(
  s: GameState,
  spin: Spin,
  before: SceneHold | undefined,
  outgoing: Outgoing,
) {
  if (s.amount || s.amountResult || s.legend?.climb?.turn || drivePlays())
    return;
  const addition = driveGainCue(s, spin);
  if (addition) playAdditionSound(addition);
  for (const [cue, after] of winCues(s, spin, before, outgoing))
    if (cue === "replay") chime(cue);
    else playSample(cue, after);
}
