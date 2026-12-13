import { boostPhase } from "./engine/boost.ts";
import type { GameState } from "./engine/types.ts";

// The same public opening game chooses both turns and the line for a
// missed entrance. Splitting a thought across stops never depends on a draw.
type Thought = string | readonly [string, string];
type Conversation = readonly ["M" | "N", Thought, Thought, string];
const exchanges = [
  [
    "M",
    "もうすぐ出番かな？",
    "次の曲、私たちのイントロ？",
    "まだ音合わせだって。",
  ],
  [
    "N",
    "めるちゃも、あの拍手！",
    "前の曲、もう終わったの？",
    "あ、まだアンコールがあるよ。",
  ],
  [
    "M",
    "ナギ、ライトがこっちに！",
    "スティック、持った？",
    "リハだって。もう一度合わせよ！",
  ],
  [
    "N",
    "ねえ、今の音、聞こえた？",
    "うん。あの幕の向こうからだ！",
    "今日は音合わせの日だって。",
  ],
  [
    "M",
    ["しっ、廊下で…", "足音がこっちに！"],
    "タッ、タタン。裏拍だね。",
    "隣の子も出番待ちか。",
  ],
  [
    "N",
    "あれ、あたしのリフ？",
    ["窓が震えてる…", "向こうから返ってくる！"],
    "隣で音合わせしてたんだ。",
  ],
  [
    "M",
    ["ナギ、手、冷たくない？", "私の手、貸そうか？"],
    "あったかい。ありがと！",
    "呼ばれるまで、このまま。",
  ],
  [
    "N",
    "スティック、一本しかない！",
    ["えっ、落とした？", "あ、髪に挟んでた！"],
    "ふふっ。まだ時間あるよ。",
  ],
  [
    "M",
    ["うそ、私の名前…", "誰か呼んだ？"],
    "幕の向こう、聴いてみて。",
    "あ、空耳か。緊張するなあ。",
  ],
  [
    "N",
    "ピック、手から滑りそう。",
    ["じゃあ、こっち。", "お守りの一枚！"],
    "ありがとう。出番まで握っとく。",
  ],
  [
    "M",
    ["心臓、速すぎる…", "曲より速いかも。"],
    "私の足で、拍を取ろっか。",
    "少し落ち着いた。待とうね。",
  ],
  [
    "N",
    "カウント、どうやって出す？",
    ["顔、上げて。", "目が合ったら始めよう！"],
    "うん。呼ばれるまで待とう。",
  ],
] as const satisfies readonly Conversation[];

function thought(words: Thought, stops: number, change: 1 | 2) {
  return typeof words === "string" ? words : words[stops >= change ? 1 : 0];
}

export function greenRoomLine(s: GameState) {
  const phase = boostPhase(s);
  if (!phase || phase === "stage") return undefined;
  const offset = phase === "first" ? 0 : phase === "second" ? 1 : 2;
  const start = Math.max(0, s.games - Number(!s.spin) - offset);
  const [speaker, first, second, miss] = exchanges[start % exchanges.length];
  const stops = s.spin?.stopped.length ?? 3;
  if (phase === "second")
    return {
      speaker: speaker === "M" ? "N" : "M",
      text: thought(second, stops, 2),
    } as const;
  return { speaker, text: phase === "first" ? thought(first, stops, 1) : miss };
}
