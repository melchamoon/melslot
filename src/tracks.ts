import { challenges } from "./engine/practice.ts";
import { challengeScores } from "./challenge-score.ts";
export const songTracks = {
  drum: "songDrum",
  guitar: "songGuitar",
  duo: "songDuo",
} as const;
// Titles are available to the ST music selector. BPM sets the timing and loop length.
export const tracks = {
  normal: ["三日月アーケード", 120],
  chance: ["幕の向こう", 132],
  songDrum: [challenges.drum[0], challengeScores.songDrum.bpm],
  songGuitar: [challenges.guitar[0], challengeScores.songGuitar.bpm],
  songDuo: [challenges.duo[0], challengeScores.songDuo.bpm],
  cz: ["走れ！ツーバス", 150],
  rush: ["雨上がりのパレード", 168],
  bonus: ["ハイタッチ！", 180],
  legend: ["ふたりのシグナル", 144],
  upper: ["虹の向こうへ", 192],
  finale: ["明日の一曲目", 150],
} as const;
export type Track = keyof typeof tracks;
export const atTracks = ["rush", "upper"] as const satisfies readonly Track[];
export type AtTrack = (typeof atTracks)[number];
export function isAtTrack(value: unknown): value is AtTrack {
  return atTracks.some((id) => id === value);
}
function isTrack(value: string): value is Track {
  return Object.hasOwn(tracks, value);
}
export const trackNames = Object.keys(tracks).filter(isTrack);
