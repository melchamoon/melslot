import type { Role, GameState } from "./engine/types.ts";
import { place } from "./story.ts";
import { latest } from "./engine/results.ts";

// Announce a stop order first. Longer banter is limited to manual play and
// specific bars so a quick auto session doesn't constantly interrupt itself.
export function onLever(s: GameState, auto: boolean) {
  if (!s.spin) return undefined;
  if (s.spin.nav && !auto) return ["left", "center", "right"][s.spin.nav[0]];
  if (!auto && s.spin.lock === 3) return "threeLock";
  if (!s.games) return "start";
  if (s.upper && s.mode === "rush" && s.left === 50 && !s.hold) return "upper";
  if (auto) return undefined;
  if (["cz", "extra"].includes(s.mode)) {
    if (s.left === 1) return s.mode === "extra" ? "lastPick" : "lastNote";
    if (s.left === 5) return s.mode === "extra" ? "link" : "eight";
  }
  if (s.mode === "normal" && !s.cue) {
    const cycle = Math.floor(s.since / 100);
    const drum = place(s) !== "frets";
    const times: Partial<Record<number, string | null>> = {
      10: cycle === 0 ? "day" : cycle === 2 ? "mirror" : null,
      35: drum ? (cycle === 0 ? "step" : "toms") : "guitar",
      48: drum && cycle % 2 === 1 ? "fastFeet" : null,
      56: drum ? "bass" : "feel",
      70: cycle % 2 ? "green" : "ready",
      90: cycle % 2 ? "rareGig" : null,
    };
    return times[s.since % 100];
  }
  return undefined;
}
export function onResult(s: GameState, prior: Prior, auto: boolean) {
  if (s.lastClip === "session") {
    if (s.mode === "extra") return "extra";
    if (s.high) return "high";
  }
  if (s.lastClip === "duo" && prior.stamps === 11) return "ticket";
  if (s.lastClip === "finale" && s.moviesMode === "off")
    return s.legend ? "legend" : "longLive";
  if (s.lastClip === "legend" && s.moviesMode === "off")
    return prior.mode === "bonus" && prior.legend ? "loop" : "legend";
  if (s.lastClip) return undefined;
  if (prior.mode === "legend" && s.mode === "bonus") return "legendEnd";
  if (s.legend?.plus) return "legendRoll";
  if ((s.legend?.value ?? 0) >= 300) return "legendLarge";
  if (s.retry) return "missed";
  const end = latest(s);
  if (end) {
    if (end.upper) return s.returning ? "rematch" : "afterStars";
    if (end.best && s.at > 1) return "fanfare";
    return end.chain ? "afterDuet" : "afterRain";
  }
  if (prior.points < 1000 && s.points >= 1000) return "thousand";
  if (prior.phase !== "st" && s.phase === "st") return "st";
  if (s.doubleNext && !prior.doubleNext) return "doubleNext";
  if (s.hold && prior.up) return "upgrade";
  if (auto) return undefined;
  if (s.boost && !s.secret && !prior.boost)
    return s.boost === 35 ? "limit" : "overdrive";
  if (s.common) return "common";
  if (s.hold && !prior.hold) return "hold";
  if (s.skills.join() !== prior.skills && s.mode === "bonus") return "skill";
  if (prior.role === "strong") return "strong";
  return undefined;
}
type Prior = Pick<
  GameState,
  "boost" | "mode" | "phase" | "points" | "doubleNext" | "hold" | "stamps"
> & {
  legend: boolean;
  reverse?: boolean;
  role: Role;
  skills: string;
  up?: boolean;
};
