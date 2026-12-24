import { pledgeTurn, pledgeWaiting, shownOmen } from "./engine/pledge.ts";
import { showsMiddleCherry } from "./engine/reels.ts";
import type { GameState } from "./engine/types.ts";
import type { Beat } from "./talk-script.ts";

type Words = Beat & { strong?: true };

// The win is certain, so neither player asks how it will end. They speak of
// the live and never of a symbol, a role or the machine.
export const vow = "最高のライブ、見せてあげる！";
const start: Words = {
  speaker: "M",
  text: "よし、ライブしよう！",
  mood: "joy",
  strong: true,
};
const turns: readonly { art: string; beats: readonly Words[] }[] = [
  {
    art: "vow-drum",
    beats: [
      { speaker: "M", text: "ドラムは、まかせて！", mood: "joy", strong: true },
    ],
  },
  {
    art: "vow-guitar",
    beats: [{ speaker: "N", text: "ギターは、まかせて。", mood: "smug" }],
  },
  {
    art: "vow-duo",
    // The answer waits for the second stop. The vow follows in large letters.
    beats: [
      { speaker: "M", text: "二人そろえば？", mood: "joy" },
      { speaker: "M", text: "二人そろえば？", mood: "joy" },
      { speaker: "N", text: "負けなし。", mood: "smug" },
    ],
  },
];
export const vowArt = turns.map(({ art }) => art);

// Nobody reacts before the cherry is on the reels. A missed one is answered
// at the third stop.
function answer(s: GameState): Words | undefined {
  const { spin } = s;
  if (!spin) return start;
  if (!showsMiddleCherry(s)) return undefined;
  return spin.stopped.at(-1) === 0
    ? {
        speaker: "M",
        text: "ナギ、最高の予感がする！",
        mood: "joy",
        strong: true,
      }
    : { speaker: "N", text: "奇遇だね。私も。", mood: "joy" };
}

export function pledgeLine(s: GameState): Words | undefined {
  if ((s.spin?.pledge && !s.spin.omen) || pledgeWaiting(s)) return answer(s);
  const turn = turns[pledgeTurn(s) - 1];
  if (!turn || shownOmen(s)) return undefined;
  const { art, beats } = turn;
  if (s.scene?.pledge) return { speaker: "", text: "", art };
  const beat = beats[Math.min(s.spin?.stopped.length ?? 3, beats.length - 1)];
  return { ...beat, art };
}
