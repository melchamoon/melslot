import type { GameState, Role } from "./engine/types.ts";
import { gameZone } from "./engine/zone.ts";
import { level } from "./engine/rush.ts";
import { place, cues } from "./story.ts";

type Speaker = "M" | "N" | "";
interface Line {
  text: string;
  speaker: Speaker;
  strong: boolean;
}
function line(text = "", speaker: Speaker = "", strong = false): Line {
  return { text, speaker, strong };
}
type Exchange = readonly [Speaker, string, string];
const rehearsal = [
  "スネア、もう少し上かな？",
  "次の曲はツーバスだよ。",
  "ハイハット、刻んでみて。",
  "目指せ、金ネーム！",
];
// This is presentation only. A reply follows the second stop, even on a
// restored spin. Choosing a line never advances the lottery's random stream.
const scenes = {
  backstage: [
    ["N", "あれ、幕が動いた？", "向こうで誰か叩いてる。"],
    ["M", "次、呼ばれたよね？", "ピック、もう握ってるよ。"],
    ["N", "アンプの音、聞こえる？", "うん。出番、近いね。"],
  ],
  session: [
    ["M", "裏拍、空けておくね。", "そこ、ギターで返す！"],
    ["N", "右足の音、もう一度。", "今度は二つ、いくよ！"],
    ["M", "このフィル、覚えてる？", "初めて合わせた曲だ！"],
  ],
  break: [
    ["N", "一拍だけ音を切るよ。", "次の頭で、せーの！"],
    ["M", "最後のタム、任せた！", "そのままサビまで！"],
  ],
  extra: [
    ["M", "客席、まだ歌ってる。", "あの声に応えよう！"],
    ["N", "私の音、届いてる？", "ずっと隣で聞いてる。"],
    ["N", "このフレーズ、二人で。", "うん、朝まで練習したね。"],
  ],
  rush: [
    ["M", "ここ、左手から！", "じゃあ私もアップから！"],
    ["N", "オルタで駆け上がるよ！", "最後はシンバルで！"],
    ["M", "ギター、前に出て！", "この音、受け取って！"],
  ],
  hold: [
    ["N", "まだ音を切らないで。", "タムを重ねてみるね！"],
    ["M", "右手、もう疲れた？", "もう一段上げられる！"],
  ],
  encore: [
    ["M", "手拍子が速くなる！", "テンポは私が取るよ。"],
    ["N", "最後の一曲、いい？", "もちろん、あの曲だよね。"],
  ],
  bonus: [
    ["M", "今の、両足で踏めた！", "記録、伸びてるよ！"],
    ["N", "次の小節、見て！", "まだ上に行けるね！"],
  ],
  drive: [
    ["M", "四拍じゃ足りない！", "もう一小節、足そう！"],
    ["N", "音が二重に聴こえる。", "二人、ぴったりだ！"],
  ],
  payout: [
    ["M", "余韻が消えないね。", "じゃあ、もう少しだけ！"],
    ["N", "今の音、録れた？", "続きも録っておこうよ。"],
  ],
} as const satisfies Record<string, readonly Exchange[]>;

function rare(role: Role) {
  return (
    role === "cherry" ||
    role === "melon" ||
    role === "chance" ||
    role === "strong"
  );
}
// A payout by itself is not a cue. Stamps and push-order navigation
// already have their own displays, so regular play stays quiet.
export function storyBeat(s: GameState): keyof typeof scenes | undefined {
  const spin = s.spin;
  if (!spin || (spin.event && spin.event !== "pass")) return undefined;
  const { role } = spin;
  const special = rare(role);
  switch (s.mode) {
    case "normal":
      if (gameZone(s) === "chance" && special) return "backstage";
      break;
    case "cz":
      if (s.passed) return undefined;
      if (special)
        return s.high || s.left === 1 || role === "strong"
          ? "break"
          : "session";
      if ((role === "bell" && !spin.common) || (s.high && role === "replay"))
        return "session";
      break;
    case "extra":
      if (!s.passed && (special || role === "replay")) return "extra";
      break;
    case "rush":
      if (!special && role !== "replay") return undefined;
      if (s.hold) return s.hold.left === 2 ? "hold" : undefined;
      if (role === "replay" && !level(s, 0) && !spin.rush?.hold)
        return undefined;
      return s.phase === "st" ? "encore" : "rush";
    case "legend":
      if (special || role === "replay") return "drive";
      break;
    case "bonus":
      if (s.bonusType === "legend") return spin.value ? "payout" : undefined;
      if (spin.points && special && s.points < 1000) return "bonus";
  }
  return undefined;
}
const prelude = {
  drum: ["スネアから入るよ。", "タム回し、いくよ！", "最後はシンバル！"],
  guitar: ["ソロ、任せて！", "オルタで刻んで……", "ここでワイリング！"],
  duo: ["ナギ、準備いい？", "二人でサビへ！", "ラスト、せーの！"],
};
export function playLine(s: GameState): Line {
  const spin = s.spin;
  if (spin?.nav) return line("数字の順に叩いて！");
  if (s.subtitles === "off" || !spin) return line();
  if (spin.event === "premium") return line("……音が消えた？", "N");
  const scene = storyBeat(s);
  if (scene) {
    const variations = scenes[scene];
    const [speaker, opening, reply] =
      variations[(s.games + (s.since % 3)) % variations.length];
    const red =
      scene === "break" ||
      spin.role === "strong" ||
      (scene === "extra" && rare(spin.role));
    return spin.stopped.length < 2
      ? line(opening, speaker, red)
      : line(reply, speaker === "M" ? "N" : "M", red);
  }
  // Existing multi-game stories continue independently of the current role.
  if (s.cue && s.mode === "normal")
    return line(prelude[s.cue.track][3 - s.cue.left]);
  if (s.hold && s.mode === "rush" && s.hold.left === 1)
    return line("最後の一音、決めて！");
  if (
    spin.role === "miss" &&
    s.mode === "normal" &&
    gameZone(s) === "normal" &&
    !spin.event &&
    s.games % 4 === 0
  ) {
    const loc = place(s);
    const lines = loc === "night" ? rehearsal : cues[loc];
    return line(lines[Math.floor(s.games / 4) % lines.length]);
  }
  return line();
}
