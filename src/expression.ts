// The order of the sheets: three rows of four faces for each player.
export const moods = [
  "talk",
  "focus",
  "surprise",
  "joy",
  "shy",
  "doubt",
  "panic",
  "smug",
  "sigh",
  "sly",
  "sad",
  "laugh",
] as const;
export type Expression = (typeof moods)[number];
export function isExpression(value: string): value is Expression {
  return moods.some((mood) => mood === value);
}
// The four faces every scene had before. They stand in for the others in the
// older illustrations and choose how a portrait moves.
type BasicMood = "talk" | "focus" | "surprise" | "joy";
export function basicMood(mood: Expression): BasicMood {
  switch (mood) {
    case "focus":
    case "surprise":
    case "joy":
      return mood;
    case "panic":
      return "surprise";
    case "smug":
    case "sly":
    case "laugh":
      return "joy";
    default:
      return "talk";
  }
}
export type Player = "M" | "N";
const surprise = [
  "今のすごい",
  "鳥肌",
  "停電",
  "音が消え",
  "あれ、",
  "待って、今",
  "鳴った",
  "聞こえた？",
  "震えて",
  "今の音、",
  "音が二重",
  "落とした",
  "えっ",
  "しっ、",
  "まさか",
  "手、冷た",
  "客席からも",
  "一本しかない",
  "消えた",
  "誰か口ずさんで",
  "足が勝手に",
  "飛んでった",
  "走っちゃった",
  "そっちが先",
  "この子……",
  "こっち見てる",
  "私が？",
];
const joy = [
  "やった",
  "名前見て",
  "ノッてきた",
  "指が動く",
  "いい感じ",
  "ひと口",
  "ライブ、楽しみ",
  "立ちたい",
  "そろった",
  "揃った",
  "ぴったり",
  "重なった",
  "つながった",
  "行く！　走ろう",
  "空いてるから",
  "わかった",
  "できた",
  "届いた",
  "受け取った",
  "花火",
  "好き",
  "ありがとう",
  "笑っ",
  "成功っ",
  "見つけた",
  "響いた",
  "いい音",
  "同じ曲",
  "その手が",
  "抜けた",
  "今度こそ",
  "今なら、ふたりで",
  "録れた",
  "楽しい",
  "最高",
  "もっと遠くへ！",
  "ふふ",
  "叩けた",
  "ありがと",
  "髪に挟んでた",
  "おやつ",
  "鍵借りちゃった",
  "合っちゃった",
  "満々だ",
  "リズム踏んでる",
  "ナイスキャッチ",
  "へへ",
  "顔いい",
  "連れて帰",
  "取れた",
  "ドラム聴いて",
  "数えたことない",
  "新入り",
];
const focus = [
  "逃げない",
  "聴いて",
  "聴こう",
  "落ち着",
  "任せ",
  "一拍",
  "拍を",
  "止め",
  "静か",
  "最後",
  "ラスト",
  "重ね",
  "息",
  "音を切",
  "集中",
  "せーの",
  "いち、に",
  "あの曲",
  "合図",
  "目を合わせ",
  "目が合ったら",
  "耳、澄まし",
  "裏で",
  "返す",
  "決める",
  "届く？",
  "届け",
  "伸ばす",
  "振り上げ",
  "もう一回",
  "あと一回",
  "もう一度",
  "次の頭",
  "下ろしたら",
  "今！",
  "逃さない",
  "勝負",
  "目を閉じ",
  "いくよ",
  "合わせ",
  "カウント",
  "譲らない",
];
// A script can name the face. Every other line reads it from its words, so
// the film, a preview, play and a restored spin always agree.
export function expressionFor(text: string): BasicMood {
  if (surprise.some((word) => text.includes(word))) return "surprise";
  if (joy.some((word) => text.includes(word))) return "joy";
  if (focus.some((word) => text.includes(word))) return "focus";
  return "talk";
}

// Fallback windows in the existing 1152 × 648 illustrations, centred on
// each player's eyes and mouth. A slow or unavailable sheet still has a cast.
type WindowCrop = readonly [file: string, x: number, y: number, size: number];
const windows = {
  talk: {
    M: ["session-entry", 422, 254, 212],
    N: ["session-entry", 770, 216, 208],
  },
  focus: {
    M: ["st-unison", 396, 212, 289],
    N: ["st-unison", 748, 202, 291],
  },
  surprise: {
    M: ["st-count", 596, 285, 269],
    N: ["rehearsal", 762, 246, 214],
  },
  joy: {
    M: ["cabinet", 842, 271, 343],
    N: ["cabinet", 315, 253, 341],
  },
} as const satisfies Record<BasicMood, Record<Player, WindowCrop>>;
export function fallbackFace(who: Player, emotion: Expression) {
  const [art, x, y, side] = windows[basicMood(emotion)][who];
  return {
    art,
    width: 115200 / side,
    left: 50 - (x * 100) / side,
    top: 50 - (y * 100) / side,
  };
}

// On a 24px circle, frame the eyes and mouth at about 1.23×.
const columns = 4;
const cell = 123;
export function sheetFace(who: Player, emotion: Expression) {
  const index = moods.indexOf(emotion);
  return {
    art: who === "M" ? "faces-m" : "faces-n",
    width: columns * cell,
    left: 50 - ((index % columns) + 0.5) * cell,
    top: 50 - (Math.floor(index / columns) + 0.5) * cell,
  };
}
export const sheetRatio = columns / Math.ceil(moods.length / columns);
