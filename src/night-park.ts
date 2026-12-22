import type { parkDisplay } from "./engine/park.ts";

type Park = NonNullable<ReturnType<typeof parkDisplay>>;

// The display receives only this turn's public cue. Either ending remains
// possible even when both players call out together.
const words = {
  normal: [
    ["M", "足音、いいリズムだね。"],
    ["N", "弦、張り替えたんだ。"],
    ["M", "ベンチでひと休みしよ。"],
    ["N", "家まで一曲ぶんかな。"],
    ["M", "つい膝、叩いちゃうな。"],
    ["N", "街灯がピックみたい。"],
    ["M", "あのサビ、頭から離れない。"],
    ["N", "鼻歌、ちょっと速いよ。"],
  ],
  red: [
    ["M", "今のフィル、もう一回！"],
    ["N", "このまま、音出しに行かない？"],
    ["M", "右足のコツ、わかったかも！"],
    ["N", "あの速弾き、今ならいける！"],
    ["M", "スティック、貸そうか？"],
    ["N", "最後の一音、合わせたい！"],
    ["M", "帰る前に、一曲どう？"],
    ["N", "そのビート、録らせて！"],
  ],
  special: [
    ["MN", "せーの、あの曲をもう一度！"],
    ["MN", "今なら、ふたりでつながる！"],
  ],
} as const;
// The red exchanges reply after the second stop. An occasional short
// pickup is the same player finishing a thought on the first stop.
const replies = [
  ["タタッ、タタン！", "その隙間、弾いていい？"],
  ["", "行く！　走ろう！"],
  ["かかとから、こう！", "その裏にギターを入れるね。"],
  ["", "私のバス、追い越してみて！"],
  ["一本ずつね。", "あ、私にも叩けた！"],
  ["", "目を閉じて、聴いてて。"],
  ["ナギも同じ曲？", "うん。あのサビ、もう一度！"],
  ["", "待って、今の録ってたの？"],
] as const;
const countIn = [
  "タン、タタン！",
  "息を合わせて…",
  "くるよ、あのサビ！",
  "聴こえる、あの音！",
  "今、同じ指動かした！",
  "一拍だけ、待って…",
  "いち、に、さん…！",
  "もう一度、最初から！",
] as const;

export function parkLine({ tone, line }: Park, stops: number) {
  const lines = words[tone];
  const [speaker, text] = lines[line % lines.length];
  const style = { strong: tone !== "normal", park: tone };
  if (tone === "red" && stops) {
    const [pickup, reply] = replies[line];
    if (stops >= 2)
      return {
        speaker: speaker === "M" ? "N" : "M",
        text: reply,
        ...style,
      } as const;
    if (pickup) return { speaker, text: pickup, ...style };
  }
  if (tone === "special" && stops) {
    const echo = words.special[(line + 1) % 2][1];
    return { speaker, text: stops === 1 ? countIn[line] : echo, ...style };
  }
  return { speaker, text, ...style };
}
