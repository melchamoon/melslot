import { boostPhase } from "./engine/boost.ts";
import type { GameState, Random, Role, Spin } from "./engine/types.ts";

// The same public opening game chooses both turns and the line for a
// missed entrance. Splitting a thought across stops never depends on a draw.
type Thought = string | readonly [string, string];
type Conversation = readonly ["M" | "N", Thought, Thought, string];
export const borrowedKey = "daily.key.borrowed";
const talks = {
  "daily.invite.snack": [
    "M",
    "今日、ちょっと寄れる？",
    "例のとこ？",
    "その前に、おやつ！",
  ],
  "daily.invite.time": [
    "N",
    "ねえ、まだ時間ある？",
    ["あるある！", "で、どこ行く？"],
    "やっぱり、もう少しここで。",
  ],
  "daily.invite.secret": [
    "M",
    ["しっ、内緒だよ？", "あそこ、空いてるって！"],
    "ほんと？　行っちゃう？",
    "まずは、いつもの寄り道！",
  ],
  "daily.invite.footstep": [
    "N",
    "今の音、聞こえた？",
    "うん、タッ、タタン！",
    "あ、めるの足だ。",
  ],
  "daily.invite.restless": [
    "M",
    ["待って、足が勝手に…", "もうリズム踏んでる！"],
    "その続き、どこでやる？",
    "とりあえず、足だけ！",
  ],
  "daily.invite.humming": [
    "N",
    "ねえ、誰か口ずさんでる？",
    ["耳、澄まして…", "あれ、私たちの曲だ！"],
    "ふふっ。めるのが移ってた。",
  ],
  "daily.invite.hands": [
    "M",
    ["ナギ、手、冷たくない？", "私の手、貸そうか？"],
    "あったかい。ありがと！",
    "このまま、のんびりしよ。",
  ],
  "daily.invite.stick": [
    "N",
    "スティック、一本しかない！",
    ["えっ、落とした？", "あ、髪に挟んでた！"],
    "ふふっ。安心したし、ひと休み。",
  ],
  "daily.invite.glance": [
    "M",
    "最後の一拍、覚えてる？",
    "目が合ったら、でしょ？",
    "今、合っちゃった。",
  ],
  "daily.invite.picks": [
    "N",
    "ピック、今日は二枚あるよ。",
    ["てことは…", "弾く気、満々だ！"],
    "一枚は、めるのお守りね。",
  ],
  "daily.invite.homework": [
    "M",
    ["うずうずしてきた…", "ナギ、叩きに行こ！"],
    "宿題、もう終わったの？",
    "あ、そっちが先だった！",
  ],
  "daily.invite.count": [
    "N",
    "カウント、どうやって出す？",
    ["顔、上げて。", "目が合ったら始めよう！"],
    "うん。今日はイメトレだけね。",
  ],
  [borrowedKey]: [
    "M",
    "こっそり鍵借りちゃった。",
    "ふふっ。行く気まんまんだね。",
    "ちょっと寄り道してこっか。",
  ],
} as const satisfies Record<string, Conversation>;
export type TalkId = keyof typeof talks;
// Empty while the opening game picks one of the regular conversations.
export type BoostTalk = "" | TalkId;

function isTalk(value: unknown): value is TalkId {
  return typeof value === "string" && Object.hasOwn(talks, value);
}
export const talkIds = Object.keys(talks).filter(isTalk);
const rotation = talkIds.filter((id) => id !== borrowedKey);
export const talkTitle = (id: TalkId) => {
  const opening: Thought = talks[id][1];
  return typeof opening === "string" ? opening : opening[0];
};

function thought(words: Thought, stops: number, change: 1 | 2) {
  return typeof words === "string" ? words : words[stops >= change ? 1 : 0];
}

// Provisional share of the eligible levers. See docs/after-school.md.
export const borrowedKeyRate = 0.125;
const openers: readonly Role[] = ["cherry", "melon", "chance", "strong"];

// Called after the accepted lever has drawn everything else. The choice
// reads only the visible role, and never the game's own random stream.
export function chooseTalk(s: GameState, rng?: Random) {
  const { spin } = s;
  if (spin?.boostView !== "first") return;
  const eligible = openers.includes(spin.role) && boostPhase(s) === "first";
  const roll = () =>
    rng ? rng() : crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
  spin.boostTalk = eligible && roll() < borrowedKeyRate ? borrowedKey : "";
}

// The third stop publishes the choice together with the phase it belongs to.
export function settleTalk(s: GameState, spin: Spin) {
  const talk = spin.boostTalk ?? s.boostTalk;
  if (talk && s.boostView && s.boostView !== "stage") s.boostTalk = talk;
  else delete s.boostTalk;
}

// Saves from before the key, or with an unknown title, keep their game and
// fall back to the regular conversation.
export function restoreTalk(s: GameState, saved: GameState) {
  if (s.spin && s.spin.boostTalk !== "" && !isTalk(s.spin.boostTalk))
    delete s.spin.boostTalk;
  if (isTalk(saved.boostTalk) && s.boostView && s.boostView !== "stage")
    s.boostTalk = saved.boostTalk;
}

export function trainingLine(s: GameState) {
  const phase = boostPhase(s);
  if (!phase || phase === "stage") return undefined;
  // A direct award has no turn of its own in this conversation. Keep the
  // sentence that is already on screen until its announcement.
  const spin = s.spin?.boostView === undefined ? undefined : s.spin;
  const offset = phase === "first" ? 0 : phase === "second" ? 1 : 2;
  const start = Math.max(0, s.games - Number(!spin) - offset);
  const talk =
    (phase === "first" && spin
      ? spin.boostTalk
      : (spin?.boostTalk ?? s.boostTalk)) || rotation[start % rotation.length];
  const [speaker, first, second, miss] = talks[talk];
  const stops = spin?.stopped.length ?? 3;
  if (phase === "second")
    return {
      speaker: speaker === "M" ? "N" : "M",
      text: thought(second, stops, 2),
    } as const;
  return { speaker, text: phase === "first" ? thought(first, stops, 1) : miss };
}
