import { livePointLimit } from "./engine/live-points.ts";
import type { SceneView } from "./scene-view.ts";
import type { GameState, Role } from "./engine/types.ts";
import { latest } from "./engine/results.ts";
import { playingResult } from "./verdict-still.ts";
import { gameZone } from "./engine/zone.ts";
import { leftVictory } from "./engine/reels.ts";
import { inPractice, practiceChange, songEnded } from "./engine/practice.ts";
import { stageVoice, stageVoices } from "./st-voices.ts";
import { screenPlace, cues } from "./story.ts";
import { parkDisplay, type ParkTone } from "./engine/park.ts";
import { parkLine } from "./night-park.ts";
import { trainingLine } from "./training-room.ts";

type Speaker = "M" | "N" | "";
interface Line {
  text: string;
  speaker: Speaker | "MN";
  strong: boolean;
  park?: ParkTone;
}
function line(text = "", speaker: Speaker = "", strong = false): Line {
  return { text, speaker, strong };
}
type Exchange = readonly [Speaker, string, string, string?];
// This is presentation only. A reply follows the second stop, even on a
// restored spin. Choosing a line never advances the lottery's random stream.
const scenes = {
  lesson: [
    ["N", "そこの裏拍、もう一度。", "今の音、残しておこう！"],
    ["M", "苦手なところ、抜けた！", "今の、全部つながった？"],
    ["M", "もう少し速くできそう。", "じゃあ原速でいこう！"],
  ],
  training: [
    ["N", "あれ、今のフィル…", "へへ、昨日の夜に考えた！"],
    ["M", "ナギ、今の顔いい！", "え、弾いてただけだよ。"],
    ["N", "アンプ、少し上げるね。", "じゃあ、こっちも強く！"],
    [
      "M",
      "見て、片手でロール！",
      "はい。ナイスキャッチ。",
      "あっ、飛んでった！",
    ],
    ["N", "ピックが一枚、消えた。", "あ、靴の裏！"],
    ["M", "また走っちゃった…", "うん。私の音、聴いて。", "一拍、ちょうだい。"],
    ["N", "この弦、張り替えたよ。", "いい音。私も鳴らそう！"],
    ["M", "あ、髪が引っかかった！", "じっとして。私が直す。"],
  ],
  session: [
    ["M", "裏拍、空けておくね。", "そこ、ギターで返す！"],
    ["N", "右足の音、もう一度。", "今度は二つ、いくよ！"],
    ["M", "このフィル、覚えてる？", "初めて合わせた曲だ！"],
  ],
  unison: [
    ["M", "両足で刻んでくよ！", "じゃあ、全部ダウンで！"],
    ["N", "運指、合わせようか。", "うん、バスも重ねる！"],
  ],
  break: [
    ["N", "一拍だけ音を切るよ。", "次の頭で、せーの！"],
    ["M", "最後のタム、任せた！", "そのままサビまで！"],
  ],
  extra: [
    ["M", "太鼓で合図を送るね！", "三味線で返すよ。"],
    ["N", "三味線の音、聴こえる？", "うん。太鼓、重ねるね！"],
    ["M", "太鼓のふちで刻むよ。", "そこに一の糸を重ねる！"],
    ["N", "三の糸、鳴らすよ！", "和太鼓もいっしょに！"],
  ],
  opening: [
    ["M", "次、ナギの番ね！", "その前にひと口！"],
    ["N", "ライブ、楽しみだね。", "うん。早く二人で立ちたいね。"],
    ["N", "める、いま歌詞飛んだ？", "へへ、ハミングで乗り切る！"],
    ["M", "サビ、いっしょに歌お！", "いいよ。私が下を歌うね。"],
  ],
  ...stageVoices,
  bonus: [
    ["M", "今の、両足で踏めた！", "今のキック、響いたよ！"],
    ["N", "次の小節、見て！", "まだ上に行けるね！"],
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
// The dialogue reserved for the current rare role can be displaced by
// a running story or a result belonging to an earlier wager.
export function rareNavigation(s: GameState): boolean {
  const spin = s.spin;
  if (!spin || spin.nav || (!rare(spin.role) && spin.role !== "middleCherry"))
    return false;
  if (
    s.judge ||
    s.amount ||
    s.verdict ||
    playingResult(s) ||
    s.mode === "finale" ||
    s.mode === "legend" ||
    parkDisplay(s) ||
    s.hold?.story ||
    practiceChange(s) ||
    (s.mode === "normal" && s.cue && !inPractice(s.cue))
  )
    return true;
  // A fresh boost tease already announces the rare role. Its following
  // exchanges belong to the earlier wager.
  if (trainingLine(s)) return spin.boostView !== "first";
  return !storyBeat(s);
}

// A payout by itself is not a cue. Stamps and push-order navigation
// already have their own displays, so regular play stays quiet.
export function storyBeat(s: GameState): keyof typeof scenes | undefined {
  const spin = s.spin;
  if (!spin || (spin.event && spin.event !== "pass" && !spin.rush?.final))
    return undefined;
  const { role } = spin;
  const special = rare(role);
  switch (s.mode) {
    case "normal":
      if (!special) return undefined;
      if (s.cue) return inPractice(s.cue) ? "lesson" : undefined;
      if (s.boost) return "training";
      break;
    case "cz":
      // Red lines promise the rainbow freeze. A weak role only promises green.
      if (special)
        return s.left === 1 || role === "strong" ? "break" : "session";
      if ((role === "bell" && !spin.common) || (s.high && role === "replay"))
        return s.high ? "unison" : "session";
      break;
    case "extra":
      if (special || role === "replay") return "extra";
      break;
    case "rush":
      if (s.hold || (!special && role !== "replay" && role !== "middleCherry"))
        return undefined;
      return stageVoice(s);
    case "legend":
      return undefined;
    case "bonus":
      if (s.bonusType === "legend") return undefined;
      if (s.bonusType === "opening" && special) return "opening";
      if (
        spin.points &&
        s.points < livePointLimit &&
        (special || (role === "replay" && s.accel))
      )
        return "bonus";
  }
  return undefined;
}
const prelude = {
  drum: [
    ["M", "右足で拍を刻むよ。", "その裏で入るね！"],
    ["N", "次のタム、届く？", "左手をくぐらせて！"],
    ["M", "ここで一度、止める。", "今！　シンバル！"],
  ],
  guitar: [
    ["N", "低い弦から駆け上がる！", "もう一度、そのリフ！"],
    ["M", "ソロの頭、空けるね。", "隙間に滑り込む！"],
    ["N", "最後の音、伸ばすよ。", "そのまま振り上げて！"],
  ],
  duo: [
    ["M", "スネアを合図に！", "裏から重ねるよ！"],
    ["N", "今度は私から！", "そのリフに返す！"],
    ["M", "息を合わせて…", "せーのっ！"],
  ],
} as const satisfies Record<string, readonly Exchange[]>;
const bridges = {
  drum: ["足はこのまま！", "次は右だよ！"],
  guitar: ["リフが返ってきた！", "まだ弦が震えてる…"],
  duo: ["ナギ、聞こえた！", "次は同じ音で！"],
};

const practiceLines = [
  ["まずは片足ずつ。", "今度は両足で！", "次はタム回し。", "通しで叩くよ！"],
  ["ピックは浅く。", "オルタに切り替え！", "ここから三連！", "あとは本番！"],
];
// These exchanges need information from the spin (including missed roles)
// that is gone after settlement. Re-read the speaker from the published
// script so an old or edited save cannot add text to the screen.
const speakers = new Map<string, Speaker>();
for (const scene of Object.values(scenes))
  for (const [lead, , reply] of scene)
    speakers.set(reply, lead === "M" ? "N" : "M");
for (const location of Object.values(cues))
  for (const [lead, words, reply] of location)
    speakers.set(reply ?? words, reply ? (lead === "M" ? "N" : "M") : lead);
for (const [i, practice] of practiceLines.entries())
  for (const words of practice) speakers.set(words, i ? "N" : "M");

export function closingReply(s: GameState): GameState["reply"] {
  const spin = s.spin;
  if (spin?.stopped.length !== 2 || playingResult(s) || s.judge || s.amount)
    return undefined;
  const { text, speaker, strong } = playLine(s);
  if (!speaker || speakers.get(text) !== speaker) return undefined;
  return { game: s.games + 1, text, strong };
}

export function keepReply(s: GameState, reply: GameState["reply"]) {
  delete s.reply;
  if (
    !reply ||
    reply.game !== s.games ||
    !s.games ||
    s.spin ||
    !speakers.has(reply.text) ||
    typeof reply.strong !== "boolean" ||
    (s.verdict && !s.czFreeze) ||
    playingResult(s) ||
    s.bonusResult ||
    s.judge ||
    s.amount ||
    s.amountResult ||
    s.legend?.value ||
    s.scene?.legend?.value ||
    (!s.czFreeze && s.mode === "bonus" && s.message) ||
    latest(s) ||
    (s.hold?.guaranteed && s.hold.left === s.hold.total)
  )
    return;
  s.reply = { game: s.games, text: reply.text, strong: reply.strong };
}

export function playLine(s: SceneView): Line {
  if (s.mode === "finale" || s.mode === "legend" || s.spin?.nav || songEnded(s))
    return line();
  const spoken = currentLine(s);
  if (!s.practiceNext) return spoken;
  // Answer the visible player, including the park's two-stop exchange.
  // A plain speech bubble makes no promise about the coming challenge.
  const place = screenPlace(s);
  const words =
    place === "night-park"
      ? "今から練習しよう！"
      : place === "training-room"
        ? "せーの、合わせてみよ！"
        : "よし、練習いこう！";
  return line(words, spoken.speaker === "M" ? "N" : "M", true);
}

function currentLine(s: GameState): Line {
  const spin = s.spin;
  const park = parkDisplay(s);
  if (park)
    return park.quiet ? line() : parkLine(park, spin?.stopped.length ?? 3);
  const exchange = trainingLine(s);
  if (exchange) return line(exchange.text, exchange.speaker);
  if (s.hold?.story && (spin || s.hold.left !== s.hold.total)) return line();
  if (practiceChange(s)) return line();
  if (s.mode === "normal" && s.cue && !inPractice(s.cue)) {
    if (!spin) {
      if (s.cue.left === 3) return line("演奏成功でセッションへ！");
      return line(
        bridges[s.cue.track][2 - s.cue.left],
        s.cue.left === 2 ? "M" : "N",
      );
    }
    const [actor, opening, reply] = prelude[s.cue.track][3 - s.cue.left];
    return spin.stopped.length < 2
      ? line(opening, actor)
      : line(reply, actor === "M" ? "N" : "M");
  }
  if (!spin) {
    const held = s.reply;
    const speaker = held?.game === s.games && speakers.get(held.text);
    return held && speaker ? line(held.text, speaker, held.strong) : line();
  }
  if (!s.hold && leftVictory(s, spin)) return line();
  const scene = storyBeat(s);
  if (scene) {
    const variations: readonly Exchange[] = scenes[scene];
    const index =
      s.games +
      (s.mode === "rush" ? Number(s.track === "guitar") : s.since % 3);
    const [speaker, opening, reply, pickup] =
      variations[index % variations.length];
    const red =
      s.mode === "rush"
        ? !!spin.rush?.hold?.guaranteed
        : scene === "break" ||
          spin.role === "strong" ||
          (scene === "extra" && rare(spin.role));
    return spin.stopped.length < 2
      ? line(spin.stopped.length && pickup ? pickup : opening, speaker, red)
      : line(reply, speaker === "M" ? "N" : "M", red);
  }
  // Existing multi-game stories continue independently of the current role.
  if (s.cue?.course && s.mode === "normal") {
    if (spin.role !== "miss" || s.cue.left % 2 === 0) return line();
    const drum = s.cue.course.target === 8;
    return line(
      practiceLines[drum ? 0 : 1][(7 - s.cue.left) / 2],
      drum ? "M" : "N",
    );
  }
  if (
    spin.role === "miss" &&
    s.mode === "normal" &&
    gameZone(s) === "normal" &&
    !spin.event &&
    s.games % 4 === 0
  ) {
    const loc = screenPlace(s);
    if (
      loc === "night-park" ||
      (loc === "training-room" && s.boostView !== "stage")
    )
      return line();
    const lines = cues[loc];
    const [speaker, words, reply] =
      lines[Math.floor(s.games / 4) % lines.length];
    if (reply && spin.stopped.length >= 2)
      return line(reply, speaker === "M" ? "N" : "M");
    return line(words, speaker);
  }
  return line();
}
