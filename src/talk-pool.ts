import { boostPhase } from "./engine/boost.ts";
import { livePointLimit } from "./engine/live-points.ts";
import { parkDisplay } from "./engine/park.ts";
import { inPractice, practiceChange } from "./engine/practice.ts";
import { lotteryRole, rareRole } from "./engine/rules.ts";
import type { GameState } from "./engine/types.ts";
import { gameZone } from "./engine/zone.ts";
import { stageVoice } from "./st-voices.ts";
import { screenPlace } from "./story.ts";

// The two-game call before the training room, and the line that declines it.
export function inviting(s: GameState) {
  const phase = boostPhase(s);
  return phase !== "" && phase !== "stage";
}

// A payout by itself is not a cue. Stamps and push-order navigation
// already have their own displays, so regular play stays quiet.
export function storyBeat(s: GameState) {
  const spin = s.spin;
  if (!spin || (spin.event && spin.event !== "pass" && !spin.rush?.final))
    return undefined;
  const { role } = spin;
  const special = rareRole(role);
  switch (s.mode) {
    case "normal":
      if (!special) return undefined;
      if (s.cue) return inPractice(s.cue) ? "lesson" : undefined;
      if (s.boost) return "training";
      break;
    case "cz":
      // Red lines promise the rainbow. A weak role only promises green.
      if (special)
        return s.left === 1 || role === "strong" ? "break" : "session";
      if (spin.common || (s.high && role === "replay"))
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
      if (!spin.points) return undefined;
      if (s.points >= livePointLimit) return special ? "bonusFull" : undefined;
      if (special || (role === "replay" && s.accel)) return "bonus";
  }
  return undefined;
}
const beatPools: Partial<
  Record<NonNullable<ReturnType<typeof storyBeat>>, string>
> = {
  lesson: "practice.lesson",
  training: "studio.rare",
  session: "session",
  unison: "unison",
  break: "breaks",
  opening: "opening",
  // A V trigger has its own calls (…Peak), so none of these ever follows one.
  intro: "live",
  rush: "live",
  encore: "live",
};

function practicePool({ target }: { target: 8 | 16 }, left: number) {
  const part = target === 8 ? "drum" : "guitar";
  if (left === 7)
    return target === 8 ? "practice.drumOpen" : "practice.handoff";
  return "practice." + part + (left === 1 ? "Last" : "");
}

// Which script belongs to the screen on this lever. It reads only what the
// player can already see: the stage, the public counter and the role.
export function talkPool(s: GameState): string | undefined {
  const { spin, cue } = s;
  if (
    !spin ||
    spin.nav ||
    s.pledge ||
    s.judge ||
    s.amount ||
    s.verdict ||
    parkDisplay(s) ||
    inviting(s) ||
    practiceChange(s)
  )
    return undefined;
  if (s.mode === "normal" && cue && !inPractice(cue))
    return "song." + cue.track + (4 - cue.left);
  const beat = storyBeat(s);
  // A strong role in a live keeps the reply that belongs to it.
  if (
    s.mode === "rush" &&
    (spin.role === "strong" || spin.role === "middleCherry")
  )
    return undefined;
  if (beat) return beatPools[beat];
  if (lotteryRole(spin) !== "miss" || s.mode !== "normal") return undefined;
  if (cue)
    return cue.course && cue.left % 2
      ? practicePool(cue.course, cue.left)
      : undefined;
  if (gameZone(s) !== "normal" || spin.event) return undefined;
  const place = screenPlace(s);
  if (place === "night-park") return undefined;
  if (place !== "training-room") return "daily." + place;
  // The lever that opens the door belongs to the change of scene.
  return s.boostView === "stage" ? "studio" : undefined;
}
// Small talk may stay silent. Every other script answers a visible cue.
export function smallTalk(pool: string) {
  return pool === "studio" || pool.startsWith("daily.");
}
