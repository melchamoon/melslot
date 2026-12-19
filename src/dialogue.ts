// Duration in seconds, speaker and text. Start times live in movie.ts.
export const captions = {
  curtain: [1.48, "M", "届け、二人の音！"],
  drum: [1.55, "M", "フィルイン、行くよっ！"],
  guitar: [1.34, "N", "ギター、任せて！"],
  duo: [1.49, "M", "一緒に、合わせよう！"],
  chapter0: [2.1, "M", "今日は、あの曲から逃げない！"],
  ready: [1.37, "N", "ドラム、準備いい？"],
  day: [1.89, "M", "開店ダッシュ、成功っ！"],
  feel: [2.02, "N", "クリックの奥に、ドラムが聞こえる！"],
  thatSong: [1.51, "M", "ナギ、あの曲さ……"],
  stillScared: [2.52, "N", "うん。もう、怖くない？"],
  didntWantItToEnd: [2.73, "M", "ううん、終わってほしくなかった！"],
  openingNumber: [1.24, "N", "次のライブ、一曲目は？"],
  countTogether: [0.65, "M", "せーのっ！"],
  songTogether: [1.32, "MN", "あの曲！！"],
} as const;
export function isCaption(key: string): key is keyof typeof captions {
  return Object.hasOwn(captions, key);
}
