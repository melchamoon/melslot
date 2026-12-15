import { parkDisplay } from "./engine/park.ts";
import { boostPhase } from "./engine/boost.ts";
import type { GameState } from "./engine/types.ts";
export function place(s: Pick<GameState, "since">) {
  const n = s.since % 100;
  return n < 10 ? "night" : n < 45 ? "arcade" : n < 90 ? "duo" : "final";
}
// A conversation can span a normal location boundary. Keep its opening
// background through the reply instead of changing it under the speakers.
export function screenPlace(s: GameState) {
  if (parkDisplay(s)) return "night-park";
  const phase = boostPhase(s);
  if (phase === "stage") return "green-room";
  if (!phase) return place(s);
  const elapsed = phase === "first" ? 0 : phase === "second" ? 1 : 2;
  const since = s.since - elapsed - Number(!s.spin && !s.scene);
  return place({ since: Math.max(0, since) });
}
export const locations = {
  "night-park": "夜の公園",
  "green-room": "楽屋",
  night: "放課後",
  arcade: "ゲームセンター",
  duo: "ふたりの選曲",
  final: "最終フレーズ",
};
export const cues = {
  "green-room": [
    ["M", "次、私たちの番だよね？", "先に手、温めとこ。"],
    ["N", "ピック、もう一枚持ってこ。"],
    ["M", "カウントは私に任せて！"],
    ["N", "廊下に足音。迎えかな？"],
    ["M", "ナギ、手、震えてない？", "見て。指でリフ弾いてるの。"],
    ["N", "あ、客席の明かりが消えた！"],
  ],
  night: [
    ["M", "スネア、もう少し上かな？", "肩、上がってるよ。"],
    ["N", "次の曲はツーバスだよ。"],
    ["N", "ハイハット、刻んでみて。", "えっ、もう速くするの？"],
    ["M", "目指せ、金ネーム！"],
  ],
  arcade: [
    ["N", "いつもの台、空いてる！", "ナギ、椅子お願い！"],
    ["M", "マイスティック、忘れてないよ。"],
    ["N", "新曲フォルダ、見てみよっか。", "あ、探してた曲！"],
    ["M", "今日はどの曲からいく？"],
  ],
  duo: [
    ["M", "ナギ、次の曲お願い！", "ふふ、もう決めてあるよ。"],
    ["N", "ドラム、準備いい？"],
    ["N", "ギターが走ったら頼むね！", "任せて、足で引っ張る！"],
    ["M", "せーので、選曲！"],
  ],
  final: [
    ["M", "ラストのタム、落ち着いて…"],
    ["N", "右足で拍を刻んで！", "ここから、息を合わせて！"],
    ["M", "このフレーズ、つなぐよ！"],
  ],
} as const;
