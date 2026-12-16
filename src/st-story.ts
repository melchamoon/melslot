import type { GameState, HoldStory } from "./engine/types.ts";
import { repriseFor, type Script } from "./st-reprise.ts";
import { announcedVictory, storyLevel } from "./engine/hold-story.ts";
import { leftVictory } from "./engine/reels.ts";
import { playingResult } from "./verdict-still.ts";

type Exchange = readonly ["M" | "N", string, string];
interface Scene {
  title: string;
  rank: string;
  question: string;
  win: string;
  miss: string;
  build: readonly [Exchange, Exchange, Exchange, Exchange, Exchange];
  final: Exchange;
}

// Any build beat can lead directly into the final exchange. Never inspect a
// pending prize to choose a line, a camera angle, or how many lights to show.
export const stories = {
  count: {
    title: "消えたカウント",
    rank: "弱",
    question: "拍は戻った…!?",
    win: "拍が戻った！",
    miss: "拍を見失った…",
    build: [
      ["N", "停電？　音が消えた！", "スティックの音、聴いて！"],
      ["M", "カッ、カッ。届く？", "もう一度！　今の速さで！"],
      ["N", "待って、客席からも…", "手拍子だ！　借りるね！"],
      ["M", "手、震えてきちゃった。", "隣にいるよ。顔を上げて！"],
      ["N", "ほら、後ろの席まで！", "みんなが刻んでくれてる！"],
    ],
    final: ["M", "いち、に、さん…！", "次の拍、信じるよ！"],
  },
  answer: {
    title: "アドリブの応酬",
    rank: "中",
    question: "ソロはつながる…!?",
    win: "ソロがつながった！",
    miss: "返しが一拍遅れた…",
    build: [
      ["N", "このソロ、返せる？", "その挑戦、受けた！"],
      ["N", "一音、余らせたよ。", "そこにスネアだ！"],
      ["M", "今度は私から！　裏拍！", "ふふっ、そう来たか！"],
      ["N", "指が追いつかない…！", "走っていいよ、拾うから！"],
      ["M", "今の速さ、もう一度！", "ふふ、ついてきてね！"],
    ],
    final: ["N", "最後のソロ、いくよ！", "その先は私の番！"],
  },
  unison: {
    title: "最後のユニゾン",
    rank: "強",
    question: "一音に重なるか…!?",
    win: "一音に重なった！",
    miss: "最後の音がずれた…",
    build: [
      ["M", "あの日、外したラスト…", "今日こそ、二人で！"],
      ["N", "ピックの先、見える？", "うん。目、離さないよ。"],
      ["M", "息まで合わせよう。", "すうっ……今、同じ。"],
      ["N", "会場が静かになった。", "ここに、私たちの音を。"],
      ["M", "心臓の音、聞こえそう。", "私のと同じ速さだ。"],
    ],
    final: ["M", "ナギ、私を見て！", "せーのっ！"],
  },
} as const satisfies Record<HoldStory, Scene>;

// Keep each line short enough for a single bubble. The guitarist's route
// shares the same cue order, so a close-up always follows its speaker.
const guitar = {
  count: [
    ["アンプが…真っ暗だ！", "ナギ、私の音を追って！"],
    ["カッ、カッ。聴こえる？", "もう少しだけ、強く！"],
    ["今、後ろでも鳴った！", "みんな、手を貸して！"],
    ["速くなってるかも…", "大丈夫。こっちを見て。"],
    ["このまま、弦も鳴らす！", "その音、追いかけるね！"],
    ["いち、に……今！", "この一音から戻す！"],
  ],
  answer: [
    ["このフレーズ、覚えてる？", "初めて組んだ日の！"],
    ["あの頃より速いよ。", "私だって！　聴いてて！"],
    ["ここでタムを回す！", "じゃあ私は弾き上げる！"],
    ["まだ先があるんだ。", "まさか、あの連打？"],
    ["あの連打、両手で返す！", "なら、もう一段上まで！"],
    ["続き、預けたよ！", "絶対、落とさない！"],
  ],
  unison: [
    ["この曲が終わったら…", "笑って、二人で帰ろう。"],
    ["もう手がくたくただよ。", "じゃ、最後は一発だけ！"],
    ["目が合ったら、吸って。", "ふふ、息まで一緒だ。"],
    ["もう客席も見えない。", "私の合図だけ見て。"],
    ["スティック、高く上げる！", "見えた。指も動くよ！"],
    ["今度こそ、ぴったりに！", "うん。せーのっ！"],
  ],
} as const satisfies Script;

export function storyTurn(s: GameState) {
  const h = s.hold;
  if (s.mode !== "rush" || !s.phase || !h?.story) return undefined;
  const total = h.total ?? 2;
  // The next beat is already committed at the third stop. Keep the old
  // illustration and its reply until the following lever is accepted.
  const beat = total - h.left + Number(!!s.spin);
  return {
    story: h.story,
    guaranteed: announcedVictory(h),
    beat,
    final: beat === total,
  };
}

// Only an accepted lever or the end of its reversal can start this sound.
// Each numbered exchange adds exactly one light. The closing lever holds
// the last colour and plays only its own cue, for every story length.
export function storyCue(s: GameState) {
  if (!s.spin || s.spin.stopped.length) return "";
  const frame = storyFrame(s, false);
  if (typeof frame?.step !== "number") return "";
  return frame.level === 5 ? "hotCut" : "session";
}

export function storyLine(s: GameState) {
  const turn = storyTurn(s);
  if (!turn?.beat) return undefined;
  const story = stories[turn.story];
  const exchange = turn.final ? story.final : story.build[turn.beat - 1];
  const [lead, ...original] = exchange;
  const script = repriseFor(s) ?? (s.track === "guitar" ? guitar : undefined);
  const [call, answer] =
    script?.[turn.story][turn.final ? story.build.length : turn.beat - 1] ??
    original;
  const reply = !s.spin || s.spin.stopped.length >= 2;
  if (!reply) return { text: call, speaker: lead };
  return { text: answer, speaker: lead === "M" ? "N" : "M" } as const;
}

export interface StoryFrame {
  story: HoldStory;
  step: "v" | "final" | "suspense" | "win" | "miss" | number;
  guaranteed?: true;
  level: number;
}

// Keep the rank in the debug selector only. The illustration and the
// changing light around the LCD carry the tension during live play.
export function storyTitle({ story, step }: StoryFrame) {
  if (step === "win" || step === "miss" || step === "v") return "";
  if (step === "final" || step === "suspense") return "ラスト一音";
  return stories[story].title;
}

// A settled result owns the LCD until the next lever, even if another
// story was drawn during its game. Never use that next draw for this cut.
export function storyFrame(
  s: GameState,
  aligning: boolean,
): StoryFrame | undefined {
  if (s.bonusResult) return undefined;
  const verdict = playingResult(s);
  if (verdict && !aligning) {
    if (!verdict.story) return undefined;
    return {
      story: verdict.story,
      step: verdict.won ? "win" : "miss",
      level: 0,
    };
  }
  const prior = s.scene;
  if ((s.verdict || aligning) && prior?.story)
    return {
      story: prior.story,
      step: "suspense",
      guaranteed: prior.guaranteed,
      level: prior.storyLevel ?? 1,
    };
  if (verdict?.story)
    return {
      story: verdict.story,
      step: "suspense",
      guaranteed: verdict.guaranteed,
      level: 1,
    };
  if (!aligning && !s.hold && s.spin && leftVictory(s, s.spin))
    return { story: "unison", guaranteed: true, level: 0, step: "v" };
  const turn = storyTurn(s);
  if (!turn) return undefined;
  const { story, guaranteed, beat, final } = turn;
  if (!beat || aligning)
    return guaranteed ? { story, guaranteed, level: 0, step: "v" } : undefined;
  return {
    story,
    guaranteed,
    step: final ? "final" : beat,
    level: storyLevel(s),
  };
}
