import { boostPhase } from "./engine/boost.ts";
import type { GameState } from "./engine/types.ts";

// One line per game. The reply and the ending depend on the first game's
// number, never on the private draw or on the number of screen repaints.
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
] as const;

export function greenRoomLine(s: GameState) {
  const phase = boostPhase(s);
  if (!phase || phase === "stage") return undefined;
  const offset = phase === "first" ? 0 : phase === "second" ? 1 : 2;
  const start = Math.max(0, s.games - Number(!s.spin) - offset);
  const [speaker, first, second, miss] = exchanges[start % exchanges.length];
  if (phase === "second")
    return { speaker: speaker === "M" ? "N" : "M", text: second } as const;
  return { speaker, text: phase === "first" ? first : miss };
}
