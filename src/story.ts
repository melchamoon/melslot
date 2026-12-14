import { parkDisplay } from "./engine/park.ts";
import { boostPhase } from "./engine/boost.ts";
import type { GameState } from "./engine/types.ts";
import { instruments } from "./chart.ts";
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
    requirement: "セッションに突入",
    body: [
      "「あたし、ナギ。ギターのオルタがさ、ドラムの音があると走らないんだ。セッションしない？」",
      "選曲画面で二人のカーソルが止まったのは、同じ曲。「雨上がりのパレード」。",
      "「じゃ、私のバスがずれたら、ギターで引っ張って！」",
    ],
  },
  {
    title: "ひとつ先のフレーズ",
    image: "frets",
    requirement: "ライブRUSHに突入",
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
    requirement: "上位ライブに突入",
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
function bothParts(s: GameState) {
  return instruments.every((part) =>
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
export function place(s: Pick<GameState, "since">) {
  const n = s.since % 100;
  return n < 10 ? "night" : n < 45 ? "arcade" : n < 90 ? "duo" : "final";
}
// A conversation can span a normal location boundary. Keep its opening
// background through the reply instead of changing it under the speakers.
export function screenPlace(s: GameState) {
  if (parkDisplay(s)) return "night-park";
  const phase = boostPhase(s);
  if (phase === "stage") return "green-room";
  if (!phase) return place(s);
  const elapsed = phase === "first" ? 0 : phase === "second" ? 1 : 2;
  const since = s.since - elapsed - Number(!s.spin && !s.scene);
  return place({ since: Math.max(0, since) });
}
export const locations = {
  "night-park": "夜の公園",
  "green-room": "楽屋",
  night: "放課後",
  arcade: "ゲームセンター",
  duo: "ふたりの選曲",
  final: "最終フレーズ",
};
export const cues = {
  "green-room": [
    ["M", "次、私たちの番だよね？", "先に手、温めとこ。"],
    ["N", "ピック、もう一枚持ってこ。"],
    ["M", "カウントは私に任せて！"],
    ["N", "廊下に足音。迎えかな？"],
    ["M", "ナギ、手、震えてない？", "見て。指でリフ弾いてるの。"],
    ["N", "あ、客席の明かりが消えた！"],
  ],
  night: [
    ["M", "スネア、もう少し上かな？", "肩、上がってるよ。"],
    ["N", "次の曲はツーバスだよ。"],
    ["N", "ハイハット、刻んでみて。", "えっ、もう速くするの？"],
    ["M", "目指せ、金ネーム！"],
  ],
  arcade: [
    ["N", "いつもの台、空いてる！", "ナギ、椅子お願い！"],
    ["M", "マイスティック、忘れてないよ。"],
    ["N", "新曲フォルダ、見てみよっか。", "あ、探してた曲！"],
    ["M", "今日はどの曲からいく？"],
  ],
  duo: [
    ["M", "ナギ、次の曲お願い！", "ふふ、もう決めてあるよ。"],
    ["N", "ドラム、準備いい？"],
    ["N", "ギターが走ったら頼むね！", "任せて、足で引っ張る！"],
    ["M", "せーので、選曲！"],
  ],
  final: [
    ["M", "ラストのタム、落ち着いて…"],
    ["N", "右足で拍を刻んで！", "ここから、息を合わせて！"],
    ["M", "このフレーズ、つなぐよ！"],
  ],
} as const;
