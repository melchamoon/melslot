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
    ["N", "まだスタジオ、空いてる？"],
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
export function parkLine({ tone, line }: Park) {
  const lines = words[tone];
  const [speaker, text] = lines[line % lines.length];
  return { speaker, text, strong: tone !== "normal", park: tone };
}
