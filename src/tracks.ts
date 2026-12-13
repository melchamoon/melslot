import { challenges } from "./engine/practice.ts";
import { challengeScores } from "./challenge-score.ts";
export const songTracks = {
  drum: "songDrum",
  guitar: "songGuitar",
  duo: "songDuo",
} as const;
// Title, tempo, stage name and jacket art for the sound room and the reels.
export const tracks = {
  normal: ["三日月アーケード", 120, "通常", "arcade"],
  chance: ["幕の向こう", 132, "前兆", "backstage"],
  songDrum: [
    challenges.drum[0],
    challengeScores.songDrum.bpm,
    "ドラム挑戦",
    "practice",
  ],
  songGuitar: [
    challenges.guitar[0],
    challengeScores.songGuitar.bpm,
    "ギター挑戦",
    "frets",
  ],
  songDuo: [
    challenges.duo[0],
    challengeScores.songDuo.bpm,
    "合奏挑戦",
    "backstage",
  ],
  cz: ["走れ！ツーバス", 150, "セッション", "session"],
  rush: ["雨上がりのパレード", 168, "ライブRUSH", "stage-red"],
  bonus: ["ハイタッチ！", 180, "ボーナス", "clear"],
  legend: ["ふたりのシグナル", 144, "DUAL DRIVE", "clear"],
  upper: ["虹の向こうへ", 192, "上位ライブ", "stage-blue"],
  finale: ["明日の一曲目", 150, "フィナーレ", "rooftop"],
} as const;
export type Track = keyof typeof tracks;
export const atTracks = ["rush", "upper"] as const satisfies readonly Track[];
export type AtTrack = (typeof atTracks)[number];
export function isAtTrack(value: unknown): value is AtTrack {
  return atTracks.some((id) => id === value);
}
export const trackNames = Object.keys(tracks).filter(isTrack);
export function isTrack(value: unknown): value is Track {
  return typeof value === "string" && Object.hasOwn(tracks, value);
}
