// Duration in seconds, speaker and text. Start times live in movie.ts.
export const captions = {
  snare: [0.71, "M", "刻むよっ！"],
  riff: [0.77, "N", "鳴らすよ！"],
  unison: [0.79, "MN", "せーのっ！"],
  meet: [1.22, "N", "合図、聞こえた？"],
  curtain: [1.48, "M", "届け、二人の音！"],
  drum: [1.55, "M", "フィルイン、行くよっ！"],
  guitar: [1.34, "N", "ギター、任せて！"],
  duo: [1.49, "M", "一緒に、合わせよう！"],
  chapter0: [2.1, "M", "今日は、あの曲から逃げない！"],
  chapter4: [3.23, "N", "フルコンだよ、めるちゃも！ねえ、名前見て！"],
  gold: [1.9, "M", "やったぁ！金ネームだよ！"],
  ready: [1.37, "N", "ドラム、準備いい？"],
  day: [1.89, "M", "開店ダッシュ、成功っ！"],
  feel: [2.02, "N", "クリックの奥に、ドラムが聞こえる！"],
  signal: [1.98, "M", "ドラムから、合図を送るよっ！"],
  answer: [1.45, "N", "その音、受け取った！"],
  legend: [1.18, "N", "デュアル、ドライブ！"],
  firework: [1.51, "M", "ナギ、花火だよっ！"],
  likeLast: [2.52, "N", "あ、今の音、あの曲の最後みたい。"],
  lastCrash: [2.73, "M", "バス、バス、最後はシンバル！"],
  tomorrow: [1.24, "N", "明日の一曲目は？"],
  countTogether: [0.65, "M", "せーの！"],
  parade: [1.32, "MN", "雨上がりのパレード！"],
} as const;
export function isCaption(key: string): key is keyof typeof captions {
  return Object.hasOwn(captions, key);
}
