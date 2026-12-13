import type { GameState } from "./engine/types.ts";
// Chapters are cumulative. A direct hit also unlocks the earlier scenes.
export const chapters = [
  {
    title: "雨上がりの一曲",
    image: "arcade",
    requirement: "最初から",
    body: [
      "雨の上がった商店街。めるちゃもは傘をたたむより先に、バッグの中のスティックを確かめた。",
      "ドラムのスキルは、金ネームまであと少し。何度やっても最後のタム回しで切れる一曲がある。",
      "「今日は、あの曲から逃げない！」",
    ],
  },
  {
    title: "右足のクセ",
    image: "practice",
    requirement: "10G 回す",
    body: [
      "ハイハット、スネア、裏バス。サビまでは完璧だった。ところが最後のタムで、またコンボが切れた。",
      "「今の、手じゃなくて右足かも」",
      "隣のギター筐体から声がした。青いパーカーの子が、ピックを弾く指で、タン、タタン、とリズムを刻んでいる。",
    ],
  },
  {
    title: "ふたりの選曲会議",
    image: "selection",
    requirement: "CZ に突入",
    body: [
      "「あたし、ナギ。ギターのオルタがさ、ドラムの音があると走らないんだ。セッションしない？」",
      "選曲画面で二人のカーソルが止まったのは、同じ曲。「雨上がりのパレード」。",
      "「じゃ、私のバスがずれたら、ギターで引っ張って！」",
    ],
  },
  {
    title: "ひとつ先のフレーズ",
    image: "frets",
    requirement: "AT に突入",
    body: [
      "イントロの一音で、いつものゲームセンターがライブハウスに変わった。",
      "ピックが弦を往復する。その裏に、右足をひとつ。今まで追いかけていたノーツが、今日は向こうからやってくる。",
      "最後のタム回し。ナギのギターが、すっと上を向いた。",
    ],
  },
  {
    title: "金色のリザルト",
    image: "clear",
    requirement: "初めての大当たり",
    body: [
      "最後のシンバルとワイリングが、ぴたりと重なった。",
      "「フルコンだよ、めるちゃも！　ねえ、名前見て！」",
      "金色に変わったネーム。記念に撮った一枚には、画面の前でハイタッチする二人の手しか写っていなかった。",
    ],
  },
  {
    title: "アンコールの約束",
    image: "stage-red",
    requirement: "大当たりを3回達成",
    body: [
      "「次は、そっちを貸して」",
      "ギターを構えためるちゃもの前で、ナギが慣れない手つきでスティックを四回鳴らした。",
      "二人の新しい目標は、パートを入れ替えてもう一度、あの曲をつなぐこと。開店直後の朝練が始まった。",
    ],
  },
  {
    title: "虹の向こうの新曲",
    image: "stage-blue",
    requirement: "上位AT に突入",
    body: [
      "二人とも、ドラムとギターで金ネーム。いつか虹色になるその日まで、毎週ここで待ち合わせ。",
      "「新曲、もう聴いた？」「ううん、初見で合わせようよ」",
      "窓の外に三日月が昇る。いつもの四拍が、今日も一曲目の合図だ。",
    ],
  },
  {
    title: "ふたりのシグナル",
    image: "session",
    requirement: "DUAL DRIVE に突入",
    body: [
      "新曲には、まるまる一小節、音のないところがあった。そこまで来るたび、ナギはピックを握ったまま首をかしげた。",
      "「一小節ぶん、ドラムを空けるから。そこは、ナギの好きに弾いて！」",
      "ナギの細かいオルタに、めるちゃもがバスを二発返す。隣の筐体の向こうで、ナギの目が笑った。二人だけの合図ができた。",
    ],
  },
  {
    title: "録音ボタン",
    image: "encore",
    requirement: "第8話の曲で両パートとも得点",
    body: [
      "ナギの最初の一音。四拍目に鳴るスティック。ふたりで作ったフレーズを、今度は本物の楽器で録った。",
      "「今日のリザルト、写真撮らなくていいの？」「うん。今度は、音で残せたから！」",
      "再生を押すと、イントロよりも先に二人の笑い声が流れた。そこだけは録り直さずにおいた。",
    ],
  },
];
export function bothParts(s: GameState) {
  return ["drum", "guitar"].every((part) =>
    [0, 1, 2].some(
      (course) => (s.scores["legend-" + part + "-" + course]?.score ?? 0) > 0,
    ),
  );
}
export function hasUnread(s: GameState) {
  const last = chapterIndex(s);
  return last > 0 && last > (s.read ?? -1);
}
export function chapterIndex(s: GameState) {
  if (s.legends) return bothParts(s) ? 8 : 7;
  if (s.top) return 6;
  if (s.hits >= 3) return 5;
  if (s.hits) return 4;
  if (s.at) return 3;
  if (s.cz) return 2;
  return s.games >= 10 ? 1 : 0;
}
export function place(s: GameState) {
  const n = s.since % 100;
  return n < 10
    ? "night"
    : n < 35
      ? "arcade"
      : n < 70
        ? s.since % 200 < 100
          ? "practice"
          : "frets"
        : n < 90
          ? "duo"
          : "final";
}
export const locations = {
  night: "リハーサル",
  arcade: "ゲームセンター",
  practice: "ドラム練習中",
  frets: "ギター練習中",
  duo: "セッション待機",
  final: "最終フレーズ",
};
export const cues = {
  arcade: [
    "いつもの台、空いてる！",
    "マイスティック、忘れてないよ。",
    "新曲フォルダ、見てみよっか。",
    "今日はどの曲からいく？",
  ],
  practice: [
    "バスはタムより一瞬あと！",
    "左足、つられないで！",
    "今のフィル、もう一回！",
    "フレーズコンボ、取れたっ！",
  ],
  frets: [
    "オルタ、右手の力を抜いて！",
    "ロングノーツは最後まで。",
    "ラストは上にワイリング！",
    "ピックの音、そろってきた！",
  ],
  duo: [
    "「ナギ、次の曲お願い！」",
    "「ドラム、準備いい？」",
    "「ギターが走ったら頼むね！」",
    "「せーので、選曲！」",
  ],
  final: [
    "ラストのタム、落ち着いて…",
    "右足で拍を刻んで！",
    "このフレーズ、つなぐよ！",
  ],
};
