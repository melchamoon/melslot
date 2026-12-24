import type { parkDisplay } from "./engine/park.ts";
import type { Beat } from "./talk-script.ts";

type Park = NonNullable<ReturnType<typeof parkDisplay>>;

// The display receives only this turn's public cue. Either ending remains
// possible even when both players call out together.
const words = {
  normal: [
    ["M", "虫の声、いいリズムだね。"],
    ["N", "弦、張り替えたんだ。"],
    ["M", "もうちょっと、ひと休みしよ。"],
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
  ["", "えっ、もう録ってるの？"],
] as const;
// The visit ends in practice. The one who listened to a single line answers
// it, and the one who opened a red exchange answers its reply.
const calls = {
  normal: [
    ["N", "joy", "そのリズムで、練習しよう！"],
    ["M", "joy", "その弦で、今から練習しよ！"],
    ["N", "talk", "ひと休みしたら、練習ね。"],
    ["M", "joy", "その一曲、練習していこ！"],
    ["N", "laugh", "膝よりドラム。練習しよう！"],
    ["M", "sly", "弾きたいんだ！　練習しよ！"],
    ["N", "joy", "じゃあ今から練習しよう！"],
    ["M", "joy", "なら、練習でそろえよ！"],
  ],
  red: [
    ["M", "joy", "もちろん！　練習で弾いて！"],
    ["N", "joy", "うん、今から練習しよう！"],
    ["M", "joy", "いいね、今すぐ練習しよ！"],
    ["N", "smug", "いいよ。練習で勝負しよう！"],
    ["M", "joy", "すごい！　このまま練習しよ！"],
    ["N", "joy", "うん、聴こえた。練習しよう！"],
    ["M", "joy", "決まり！　練習に行こ！"],
    ["N", "laugh", "うん。続きは練習で録ろう！"],
  ],
} as const;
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

export function parkCall({ quiet, tone, line }: Park): Beat {
  const [speaker, mood, text] =
    quiet || tone === "special"
      ? (["M", "joy", "今から練習しよう！"] as const)
      : calls[tone][line];
  return { speaker, mood, text };
}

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
