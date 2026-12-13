import type { GameState, HoldStory } from "./engine/types.ts";
import { playingResult } from "./verdict-still.ts";

type Exchange = readonly ["M" | "N", string, string];
interface Scene {
  title: string;
  rank: string;
  question: string;
  win: string;
  miss: string;
  build: readonly [Exchange, Exchange, Exchange, Exchange];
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
      ["N", "停電？　音が消えた！", "スティックの音を聴いて！"],
      ["M", "カッ、カッ。聴こえる？", "うん、こっちにも届いた！"],
      ["N", "客席からも手拍子が！", "みんなで拍を刻もう！"],
      ["M", "もう少し大きく叩くよ！", "私も足で数えるね！"],
    ],
    final: ["M", "いち、に、さん…！", "次の拍で入るよ！"],
  },
  answer: {
    title: "アドリブの応酬",
    rank: "中",
    question: "ソロはつながる…!?",
    win: "ソロがつながった！",
    miss: "返しが一拍遅れた…",
    build: [
      ["N", "ギターソロ、受けてみて！", "アドリブ勝負だね！"],
      ["N", "今の三連、返せる？", "タタタッ！　どう？"],
      ["M", "次は裏から叩くよ！", "じゃあ私も裏から！"],
      ["N", "弦を弾いたら交代ね！", "その音、逃さないよ！"],
    ],
    final: ["N", "ラストのソロ、いくよ！", "スネアで返す！"],
  },
  unison: {
    title: "最後のユニゾン",
    rank: "強",
    question: "一音に重なるか…!?",
    win: "一音に重なった！",
    miss: "最後の音がずれた…",
    build: [
      ["M", "最後の一音、二人で！", "目を合わせていこう！"],
      ["N", "私の右手、見える？", "うん、ピックの先まで！"],
      ["M", "息を吸うのも一緒にね。", "すうっ…、ふたりで。"],
      ["N", "客席が静かになったね。", "二人の音で埋めよう！"],
    ],
    final: ["M", "スティックを下ろしたら…", "せーのっ！"],
  },
} as const satisfies Record<HoldStory, Scene>;

export function storyTurn(s: GameState) {
  const h = s.hold;
  if (s.mode !== "rush" || !s.phase || !h?.story) return undefined;
  const total = h.total ?? 2;
  // The next beat is already committed at the third stop. Keep the old
  // illustration and its reply until the following lever is accepted.
  const beat = total - h.left + Number(!!s.spin);
  return {
    story: h.story,
    guaranteed: h.guaranteed,
    beat,
    final: beat === total,
  };
}

// Only an accepted lever or the end of its reversal can start this sound.
// The final question keeps the previous rim color, without another rise.
export function storyAccent(s: GameState) {
  return (
    !!s.spin &&
    !s.spin.stopped.length &&
    typeof storyFrame(s, false)?.step === "number"
  );
}

export function storyLine(s: GameState) {
  const turn = storyTurn(s);
  if (!turn?.beat) return undefined;
  const story = stories[turn.story];
  const [lead, call, answer] = turn.final
    ? story.final
    : story.build[turn.beat - 1];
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
  const turn = storyTurn(s);
  if (!turn) return undefined;
  const { story, guaranteed, beat, final } = turn;
  if (!beat || aligning)
    return guaranteed ? { story, guaranteed, level: 0, step: "v" } : undefined;
  return {
    story,
    guaranteed,
    step: final ? "final" : beat,
    level: final ? beat - 1 : beat,
  };
}
