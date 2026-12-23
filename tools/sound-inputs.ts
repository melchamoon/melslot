import type { BonusMusic } from "../src/bonus-track.ts";
import type { Cue } from "../src/sample-bank.ts";
import type { Part } from "../src/zone-score.ts";

// Local authoring only. These names never become URLs or display labels.
export const bonusInputs: Record<BonusMusic, string> = {
  originalBonus: "bonus-theme.mp3",
  prologueBonus: "bonus-prologue.mp3",
  singleBonus: "bonus-single.mp3",
  blueBonus: "bonus-blue.mp3",
  driveBonus: "dual-drive.mp3",
};
export const loopInputs: Record<Part, string> = {
  rehearsal: "practice.wav",
  session: "session.wav",
  festival: "wagakki-session.wav",
  live: "live-rush.wav",
  park: "night-park.wav",
  stChance: "st-chance.wav",
  encore: "encore-rush.wav",
  starMine: "star-mine.flac",
};
// Cues for chances, upgrades and wins are about 3.5 dB above their
// original mix. The bank stores gain in whole percent, rounded down.
export const sampleInputs: Record<Cue, [string, number, number?]> = {
  freeze: ["reel-lock.wav", 31],
  reveal: ["reel-reverse.wav", 27],
  power: ["training-entry.mp3", 43],
  dialogue: ["dialogue.mp3", 12],
  result: ["bonus-result.mp3", 21],
  session: ["session-accent.mp3", 24],
  // Measured in LUFS before gain: -9.4, +2.1, -0.4 and -0.2.
  reelStop: ["reel-stop.wav", 18, 2],
  jackpot: ["jackpot.wav", 21, 10],
  rise: ["symbol-upgrade.wav", 18, 4],
  stEntry: ["st-entry.wav", 27, 7],
  // Before gain: -15.4, -12.1, -19.3, -15.8, -14.6, -9.4 LUFS. Leave
  // headroom for a simultaneous reel strike and practice upgrade.
  giftMiss: ["koke.mp3", 65],
  failure: ["failure.mp3", 85],
  navLever: ["nav-lever.wav", 25],
  rareNav: ["rare-nav.mp3", 30],
  rapidStop: ["rapid-stop.wav", 26, 4],
  bonusTitle: ["bonus-title.wav", 26, 5],
  pageTurn: ["stage-scratch.mp3", 45],
  sessionRewind: ["vinyl-rewind.mp3", 90],
  // -18.2 LUFS before gain. Plays alone on the revival lever.
  revivalTitle: ["revival-title.mp3", 100],
  // STAR MINE. Cut from a drum and guitar take made for the stage.
  skyTomLow: ["sky-tom-low.flac", 85],
  skyTomMid: ["sky-tom-mid.flac", 85],
  skyKick: ["sky-kick.flac", 70],
  skyCrash: ["sky-crash.flac", 48],
  skyClap: ["sky-clap.flac", 80],
  skyPower: ["sky-power.flac", 66],
  skyRiser: ["sky-riser.flac", 62],
  skyBoom: ["sky-boom.flac", 60],
  skyBurst: ["sky-burst.flac", 55],
  skyWhistle: ["sky-whistle.flac", 34],
  skySoar: ["sky-soar.flac", 42],
  skyCrackle: ["sky-crackle.flac", 50],
  skyChime: ["session-chime.mp3", 24],
  // Killy（効果音ラボ）「ドーン」don-1.mp3, audition mix at -21 LUFS.
  episodeHit: ["episode-hit.mp3", 100],
  moveTitle: ["move-title.wav", 200, 116707 / 44100],
  bell: ["bell-win.mp3", 25],
  melon: ["watermelon-win.mp3", 17],
  cherry: ["cherry-win.mp3", 30],
  skillUp: ["practice-blue.mp3", 30],
  fullCombo: ["practice-green.mp3", 31],
  excellent: ["practice-red.mp3", 21],
  // Original integrated LUFS of the four WAVs: -0.7, +1.1, +1.1 and +1.6.
  // Leave room for the opening rise, a dialogue cue and overlapping stops.
  buildUp: ["build-up.wav", 13, 4],
  normalCut: ["normal-cut.mp3", 43],
  hotCut: ["hot-cut.wav", 18, 5],
  mechanism: ["mechanism.wav", 15, 10],
  jackpotHit: ["jackpot-hit.wav", 19, 6],
  // -5.4 LUFS before gain. Keep the full decay under the siren.
  driveBlackout: ["drive-blackout.wav", 29, 126147 / 44100],
  // +1.5 LUFS before gain. Plays over DUAL DRIVE's music and reel hits.
  sirenHigh: ["siren-high.wav", 14, 7],
  // HSS02 measures -1.6 to +2.6 LUFS before gain. Preserve the baked timing.
  overlayIntroAHalf: ["overlay-intro-a-half.wav", 13, 2],
  overlayIntroAOne: ["overlay-intro-a-one.wav", 13, 2],
  overlayIntroBHalf: ["overlay-intro-b-half.wav", 13, 2],
  overlayIntroBOne: ["overlay-intro-b-one.wav", 13, 2],
  overlayIntroCHalf: ["overlay-intro-c-half.wav", 13, 2],
  overlayIntroCOne: ["overlay-intro-c-one.wav", 13, 2],
  overlayIntroDHalf: ["overlay-intro-d-half.wav", 13, 2],
  overlayIntroDOne: ["overlay-intro-d-one.wav", 13, 2],
  overlayResultSmallA: ["overlay-result-small-a.wav", 13, 5],
  overlayResultSmallB: ["overlay-result-small-b.wav", 13, 5],
  overlayResultMediumA: ["overlay-result-medium-a.wav", 13, 5],
  overlayResultMediumB: ["overlay-result-medium-b.wav", 13, 5],
  overlayResultLargeA: ["overlay-result-large-a.wav", 13, 5],
  overlayResultLargeB: ["overlay-result-large-b.wav", 13, 5],
  overlayResultRainbowA: ["overlay-result-rainbow-a.wav", 13, 5],
  overlayResultRainbowB: ["overlay-result-rainbow-b.wav", 13, 5],
};
