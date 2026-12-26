import type { GameState, HoldStory, Technique } from "./engine/types.ts";
import {
  announcedVictory,
  storyLevel,
  moveRim,
  moves,
} from "./engine/hold-story.ts";
import { leftVictory } from "./engine/reels.ts";
import { playingResult } from "./verdict-still.ts";

export const chargeCuts = [1, 6, 12] as const;

export const stories = {
  count: { question: "叩き込め！", win: "会心の一打！" },
  answer: {
    question: "響かせろ！",
    win: "響き渡った！",
  },
  unison: {
    question: "決めろ、二人で！",
    win: "ユニゾン成功！",
  },
};
export interface StoryFrame {
  story: HoldStory;
  step: "v" | "final" | "suspense" | "win" | "miss" | number;
  guaranteed?: true;
  level: number;
  cut?: number;
  move?: Technique;
  pursuit?: true;
  stops?: number;
  charge?: number;
}
const splitAt = [2, 2, 3, 2, 2, 3, 2, 2, 7] as const;

export function storyMove(f: StoryFrame) {
  if ((f.step !== "final" && f.step !== "suspense") || !f.move)
    return undefined;
  const title = moves[f.move - 1];
  const split = splitAt[f.move - 1];
  const face = f.move === 9 ? 2 : f.move >= 6 ? 1 : 0;
  return { title, split, face };
}

export function storyTitle(f: StoryFrame) {
  if (typeof f.step === "number") return "HOLD";
  return storyMove(f)?.title ?? "";
}

export function storyCue(s: GameState) {
  if (!s.spin || s.spin.stopped.length) return "";
  const f = storyFrame(s, false);
  if (!f) return "";
  if (f.step === "final" && f.move) return "rapidStop";
  if (typeof f.step !== "number" || f.step < 2) return "";
  return f.step === 2 ? "chargeGreen" : "chargeRed";
}

// The gains of three stops, in any order, and the tickets each order holds.
// Any sequence with a gain of four holds a single ticket. Sequences ending on
// the fifth segment are also rare, as the next lever then adds four.
const openingTickets: Record<string, number> = {
  "113": 3,
  "122": 3,
  "123": 30,
  "222": 168,
  "133": 12,
  "223": 48,
  "233": 12,
};
const continuationTickets: Record<string, number> = {
  "112": 3,
  "113": 6,
  "122": 33,
  "123": 9,
  "222": 57,
  "133": 3,
  "223": 16,
};

// The next lever, not a stop, crosses into the next colour. It adds at most
// four, so every game ends on five or more of its eight segments.
// No game RNG or extra save data is needed.
function chargePatterns(start: number, tickets: Record<string, number>) {
  const patterns: number[][] = [];
  for (let a = 1; a <= 4; a++)
    for (let b = 1; b <= 4; b++)
      for (let c = 1; c <= 4; c++) {
        const end = start + a + b + c;
        if (end < 5 || end > 8) continue;
        const gains = [a, b, c].sort((x, y) => x - y).join("");
        const count = gains.includes("4") ? 1 : tickets[gains];
        for (let i = 0; i < count; i++)
          patterns.push([start, start + a, start + a + b, end]);
      }
  return patterns;
}
const opening = chargePatterns(0, openingTickets);
const continuation = chargePatterns(1, continuationTickets);
export function chargeValue(game: number, step: number, stops: number) {
  const choices = step === 1 ? opening : continuation;
  const seed = Math.imul(game + 1, 0x9e3779b1) >>> 0;
  const index = (seed ^ (seed >>> 16)) >>> 0;
  return (step - 1) * 8 + choices[index % choices.length][stops];
}

export function storyFrame(
  s: GameState,
  aligning: boolean,
): StoryFrame | undefined {
  if (s.parody || s.bonusResult) return undefined;
  const active = playingResult(s);
  if (active && !aligning) {
    if (!active.story) return undefined;
    return { story: active.story, step: active.won ? "win" : "miss", level: 0 };
  }
  const pending = s.verdict ?? (aligning ? active : undefined);
  if (pending?.story && pending.move)
    return {
      story: pending.story,
      step: "suspense",
      guaranteed: pending.guaranteed,
      move: pending.move,
      level: pending.move === 9 ? 5 : (pending.rim ?? 0),
      stops: 3,
    };
  if (!aligning && !s.hold && s.spin && leftVictory(s, s.spin))
    return { story: "unison", guaranteed: true, level: 0, step: "v" };
  const h = s.hold;
  if (s.mode !== "rush" || !h?.story || !h.total) return undefined;
  const guaranteed = announcedVictory(h);
  const beat = h.total - h.left + Number(!!s.spin);
  const story = h.story;
  if (!beat || aligning)
    return guaranteed ? { story, guaranteed, level: 0, step: "v" } : undefined;
  const stops = s.spin?.stopped.length ?? 3;
  if (beat === h.total)
    return {
      story,
      guaranteed,
      step: "final",
      level: moveRim(h),
      move: h.move,
      pursuit: h.pursuit,
      stops,
    };
  return {
    story,
    guaranteed,
    step: beat,
    level: storyLevel(s),
    cut: chargeCuts[beat - 1],
    // Settlement increments games and clears spin on the same stop.
    charge: chargeValue(s.games - Number(!s.spin), beat, stops),
    stops,
  };
}
