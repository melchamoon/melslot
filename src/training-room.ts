import { boostPhase } from "./engine/boost.ts";
import type { GameState, Spin } from "./engine/types.ts";
import { talkBeat, talks } from "./talks.ts";

export const borrowedKey = "daily.key.borrowed";
// Provisional share of the eligible levers. See docs/after-school.md.
export const borrowedKeyRate = 0.125;

// An invitation spans two games, with a third line when it is declined.
const turns = { first: 0, second: 1, miss: 2 } as const;
function isInvite(value: unknown): value is string {
  return typeof value === "string" && talks.get(value)?.turns.length === 3;
}
export const talkIds = [...talks.keys()].filter(isInvite);
export const talkTitle = (id: string) =>
  talks.get(id)?.turns[0].find(({ text }) => /[^…。]/.test(text))?.text ?? "";

// The third stop publishes the choice together with the phase it belongs to.
export function settleTalk(s: GameState, spin: Spin) {
  const talk =
    spin.boostView === "first"
      ? spin.boostTalk
      : (spin.boostTalk ?? s.boostTalk);
  if (talk && s.boostView && s.boostView !== "stage") s.boostTalk = talk;
  else delete s.boostTalk;
}

// Saves with an unknown title keep their game and only lose the words.
export function restoreTalk(s: GameState, saved: GameState) {
  if (s.spin && !isInvite(s.spin.boostTalk)) delete s.spin.boostTalk;
  if (isInvite(saved.boostTalk) && s.boostView && s.boostView !== "stage")
    s.boostTalk = saved.boostTalk;
}

export function invitation(s: GameState, settled = 3) {
  const phase = boostPhase(s);
  if (!phase || phase === "stage") return undefined;
  // A direct award has no turn of its own in this conversation. Keep the
  // sentence that is already on screen until its announcement.
  const spin = s.spin?.boostView === undefined ? undefined : s.spin;
  const id =
    phase === "first" && spin
      ? spin.boostTalk
      : (spin?.boostTalk ?? s.boostTalk);
  return id
    ? {
        id,
        beat: talkBeat({ id }, spin?.stopped.length ?? settled, turns[phase]),
      }
    : undefined;
}
