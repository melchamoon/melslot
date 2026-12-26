import { displayedScene } from "./scene-view.ts";
import {
  driveGainCue,
  payoutCue,
  practiceCue,
  victoryCue,
} from "./engine/sound-cues.ts";
import { pendingSession } from "./engine/session-signal.ts";
import { fillsCard } from "./engine/stamp.ts";
import { livePointLimit } from "./engine/live-points.ts";
import type { Effect } from "./audio.ts";
import type { GameState, SceneHold, Spin } from "./engine/types.ts";

// Settling the third stop erases these facts: whether the order was on screen,
// whether this replay fills the stamp card, and whether a middle cherry rolls
// the points up to MAX, which has a sound of its own.
export function outgoingCues(s: GameState) {
  const { spin } = s;
  return {
    order: !!spin?.nav,
    filled: fillsCard(s),
    rolls: s.mode === "bonus" && !!spin?.points && s.points < livePointLimit,
  };
}
export type Outgoing = ReturnType<typeof outgoingCues>;

// The invitation waits for the attack of the payout or the stamp.
const answer = 0.35;

function winCue(
  s: GameState,
  spin: Spin,
  before: SceneHold | undefined,
  { order, filled, rolls }: Outgoing,
) {
  const addition = driveGainCue(s, spin);
  // In an ST a middle cherry fills the gauge even when the reels miss it.
  if (spin.role === "middleCherry") {
    if (before?.mode === "rush" && !spin.idle) return "gaugeMax";
    if (addition || rolls) return "";
  }
  if (filled) return "stampCard";
  const cue = payoutCue(s, spin);
  // A drive gain already covers the replay chime.
  if (cue === "replay" && addition) return "";
  // Only a bell is navigated. A gain or a win on the same stop is bigger news.
  if (order && s.lastRole !== spin.role)
    return addition || victoryCue(s, spin) ? "" : "navMiss";
  return cue === "bell" && order ? "orderBell" : cue;
}

// Every sound of a settled third stop besides a drive gain, with the seconds
// each one waits. Two heavy accents never share the same stop.
export function winCues(
  s: GameState,
  spin: Spin,
  before: SceneHold | undefined,
  outgoing: Outgoing,
) {
  const list: [cue: Effect | "replay", after?: number][] = [];
  const upgrade = practiceCue(s, before?.cue);
  const cue = winCue(s, spin, before, outgoing);
  const heavy = cue === "middleCherry" || cue === "strongSession";
  // The red lamp is bigger news than a strong symbol, not a middle cherry.
  const red = upgrade === "practiceRed";
  if (cue && !(red && cue === "strongSession")) list.push([cue]);
  if (upgrade && !(red && cue === "middleCherry")) list.push([upgrade]);
  if (heavy || s.parody) return list;
  if (displayedScene(s).practiceNext)
    list.push(["invitation", cue ? answer : undefined]);
  // The session and ST questions already have a heavy third stop.
  if (before?.mode === "normal" && s.verdict && !pendingSession(s.verdict))
    list.push([before.pledge ? "victory" : "question"]);
  return list;
}
