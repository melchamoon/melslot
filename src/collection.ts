import type { Clip, GameState } from "./engine/types.ts";
import { challenges } from "./engine/practice.ts";
// Unlock only the clip selected at the end of a completed spin.
// Two state transitions in the same game may share an announcement.
export const clips = {
  drum: [challenges.drum[0], "ドラムの楽曲に挑戦"],
  guitar: [challenges.guitar[0], "ギターの楽曲に挑戦"],
  duo: [challenges.duo[0], "二人の楽曲に挑戦"],
  session: ["セッション", "セッションに突入"],
  live: ["ライブ開幕", "ライブRUSHに突入"],
  bonus: ["フルコンボ", "赤7の100枚に当選"],
  double: ["ダブルボーナス", "赤7ダブルに当選"],
  episode: ["金色のリザルト", "赤7の300枚に当選"],
  blue: ["ブルーソロ", "通常のライブRUSHで青7に当選"],
  encore: ["アンコール", "ボーナスを完走"],
  countdown: ["エクストラトラック", "カウントダウンが発生"],
  premium: ["プレミアライブ", "上位ライブRUSHで青7に当選"],
  legend: ["ふたりのシグナル", "DUAL DRIVEに突入"],
  finale: ["明日の一曲目", "1ライブで差枚＋2,400枚を達成"],
};

export function isClip(key: unknown): key is Clip {
  return typeof key === "string" && Object.hasOwn(clips, key);
}
export function library(saved: GameState) {
  const result: GameState["movies"] = {};
  // Retain the most recent clip from saves made before the theater existed.
  for (const key of Object.keys(clips).filter(isClip)) {
    const count = saved.movies?.[key];
    if (Number.isSafeInteger(count) && count != null && count > 0)
      result[key] = count;
    else if (!saved.movies && saved.lastClip === key) result[key] = 1;
  }
  return result;
}
