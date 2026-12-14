import type { Cue } from "../src/sample-bank.ts";
import type { Part } from "../src/zone-score.ts";

// Local authoring only. These names never become URLs or display labels.
export const bonusInput = "bonus-theme.mp3";
export const loopInputs: Record<Part, string> = {
  rehearsal: "practice.wav",
  session: "session.wav",
  festival: "wagakki-session.wav",
  live: "live-rush.wav",
  park: "night-park.wav",
};
export const sampleInputs: Record<Cue, [string, number, number?]> = {
  freeze: ["reel-lock.wav", 21],
  reveal: ["reel-reverse.wav", 18],
  power: ["green-room-entry.mp3", 29],
  dialogue: ["dialogue.mp3", 12],
  result: ["bonus-result.mp3", 21],
  session: ["session-accent.mp3", 16],
  // Measured in LUFS before gain: -9.4, +2.1, -0.4 and -0.2.
  reelStop: ["reel-stop.wav", 18, 2],
  jackpot: ["jackpot.wav", 14, 10],
  rise: ["symbol-upgrade.wav", 12, 4],
  stEntry: ["st-entry.wav", 18, 7],
  // Before gain: -15.4, -12.1, -19.3, -15.8, -14.6, -9.4 LUFS. Leave
  // headroom for a simultaneous reel strike and practice upgrade.
  bell: ["bell-win.mp3", 22],
  melon: ["watermelon-win.mp3", 17],
  cherry: ["cherry-win.mp3", 30],
  skillUp: ["practice-blue.mp3", 20],
  fullCombo: ["practice-green.mp3", 21],
  excellent: ["practice-red.mp3", 14],
  // Match the first 250 ms of the former cue, preserving its attack.
  blueGain: ["blue-gain.mp3", 23],
  // Original integrated LUFS: -0.7, +3.1, +1.1, +1.1 and +1.6.
  // Leave room for the opening rise, a dialogue cue and overlapping stops.
  buildUp: ["build-up.wav", 9, 4],
  impact: ["impact.wav", 7, 6],
  hotCut: ["hot-cut.wav", 12, 5],
  mechanism: ["mechanism.wav", 10, 10],
  jackpotHit: ["jackpot-hit.wav", 13, 6],
};
