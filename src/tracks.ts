// Title, tempo, stage name and jacket art for the sound room and the reels.
export const tracks = {
  normal: ["三日月アーケード", 120, "通常", "story0"],
  cz: ["走れ！ツーバス", 150, "セッション", "story1"],
  rush: ["雨上がりのパレード", 168, "ライブRUSH", "scene1"],
  bonus: ["ハイタッチ！", 180, "ボーナス", "story2"],
  legend: ["ふたりのシグナル", 144, "DUAL DRIVE", "legend"],
  upper: ["虹の向こうへ", 192, "上位ライブ", "nagi2"],
  finale: ["明日の一曲目", 150, "フィナーレ", "rooftop"],
} as const;
export type Track = keyof typeof tracks;
export const trackNames = Object.keys(tracks).filter(isTrack);
export function isTrack(value: unknown): value is Track {
  return typeof value === "string" && Object.hasOwn(tracks, value);
}
