import type { GameState } from "./engine/types.ts";

// Small, playable exchanges before a story. The drummer (M) and guitarist
// (N) answer each other on the second stop. Keep replies unique for restore.
export const stageVoices = {
  intro: [
    ["M", "スティック、滑りそう。", "私も。手、震えてる。"],
    ["N", "最初の音、聴こえた？", "うん。奥まで届いてた！"],
    ["M", "カウント、速かった？", "ううん、弾きやすいよ。"],
    ["N", "あのミス、覚えてる？", "今日は拾える気がする！"],
    ["M", "客席、手が上がった！", "あの子、また来てる！"],
    ["N", "弦、鳴らしていい？", "ハイハットで入るね。"],
  ],
  rush: [
    ["M", "ここ、左手から！", "じゃあ私もアップから！"],
    ["N", "オルタで駆け上がるよ！", "最後はシンバルで！"],
    ["M", "ギター、前に出て！", "この音、受け取って！"],
    ["N", "今の、ちょっと跳ねた？", "うん。もう一回やろう！"],
    ["M", "右足、まだ動くよ！", "なら、速い方でいく？"],
    ["N", "ピック、持ち替えたよ。", "音、少し丸くなったね。"],
  ],
  encore: [
    ["M", "手拍子が速くなる！", "つられずに、いこうね。"],
    ["N", "最後の一曲、いい？", "もちろん、あの曲だよね。"],
    ["M", "まだ拍手、聴こえる？", "みんな、帰らないね。"],
    ["N", "指、もう痛くない？", "あと少し叩かせて！"],
    ["M", "最後、少し溜める？", "目が合ったら入るね。"],
    ["N", "今日は短く感じるね。", "終わるの、惜しいな。"],
  ],
  introPeak: [
    ["M", "あの速さでいくよ！", "待ってた、その合図！"],
    ["N", "最初から飛ばすよ！", "バスも両足でいく！"],
    ["M", "ナギ、音を重ねて！", "任せて。ここからだ！"],
    ["N", "一気に鳴らそう！", "スネア、響かせるよ！"],
  ],
  rushPeak: [
    ["N", "ここのソロ、任せて！", "タムで送り出すよ！"],
    ["M", "この連打、ついてきて！", "全部、弾き切るよ！"],
    ["N", "高い方まで駆け上がる！", "頂上で合わせよう！"],
    ["M", "サビの頭、決めよう！", "目を閉じても合うよ！"],
  ],
  encorePeak: [
    ["M", "最後の力、貸して！", "私の音、全部あげる！"],
    ["N", "みんな、歌ってるよ！", "その声に応えよう！"],
    ["M", "まだ終わりたくない！", "じゃあ、もう一度！"],
    ["N", "あの日の続きを弾くよ！", "今度は二人で最後まで！"],
  ],
} as const;

export function stageVoice(s: GameState) {
  // Only a public V trigger changes the cue. A fortunate roll, a missed
  // roll and a replay that won't start a story must sound exactly alike.
  const v = s.spin?.rush?.hold?.guaranteed;
  if (s.phase === "intro") return v ? "introPeak" : "intro";
  if (s.phase === "st") return v ? "encorePeak" : "encore";
  return v ? "rushPeak" : "rush";
}
