import {
  maxStageGames,
  validBoostPhase,
  type BoostPhase,
} from "../engine/boost.ts";
import { debugBuild } from "../build.ts";
import { settleScenery } from "../scenery.ts";
import { chooseTalk } from "../talk-draw.ts";
import { inPractice, validCue } from "../engine/practice.ts";
import type { Cue, Flag, GameState, Hint, Route } from "../engine/types.ts";

// Applied once between the accepted lever draw and the first save. All
// remaining changes are ordinary engine transitions, including after reload.
export interface PracticeDetails {
  boost?: number;
  boostPhase?: Exclude<BoostPhase, "">;
  boostTalk?: string;
  boostEnd?: "" | "practice";
  game?: number;
  route?: Route;
  prize?: Cue["prize"];
  track?: "auto" | Cue["track"];
  marks?: Hint[];
  previous?: Hint[];
  hint?: "auto" | Hint;
  songGame?: 0 | 1 | 2 | 3;
}

function within(n: number | undefined, max: number) {
  return Number.isInteger(n) && n !== undefined && n > 0 && n <= max;
}
export function practiceCue(details: PracticeDetails) {
  return configure({ track: "duo", left: 3, prize: "" }, details);
}
// An ordinary practice from its first game, as a third stop leads to one.
export const practiceStart = () => practiceCue({ game: 1, songGame: 0 });
function configure(c: Cue, d: PracticeDetails): Cue {
  const prize = d.prize ?? c.prize;
  const fixedTrack = d.track && d.track !== "auto" ? d.track : undefined;
  const entered = inPractice(c) ? 0 : 4 - c.left;
  const song = d.songGame ?? entered;
  const game = d.game ?? (c.course?.target ?? 8) - (entered ? 0 : c.left - 1);
  const target = game > 8 ? 16 : 8;
  const route = d.route ?? c.course?.route ?? "short";
  const count = song ? 8 : (game - 1) % 8;
  const marks = Array.from({ length: count }, (_, i) =>
    i === 7 ? 0 : ((d.marks ?? c.course?.marks)?.[i] ?? 0),
  );
  const course: NonNullable<Cue["course"]> = {
    target,
    marks,
    route: target === 16 || (song && route === "skip") ? "short" : route,
  };
  if (target === 16) {
    const previous = d.previous ?? c.course?.previous;
    course.previous = Array.from({ length: 8 }, (_, i) =>
      i < 7 ? (previous?.[i] ?? 0) : 0,
    );
    course.continued = route === "retry" ? "retry" : "skip";
  }
  if (fixedTrack) course.fixedTrack = fixedTrack;
  if (d.hint !== undefined && d.hint !== "auto") course.nextHint = d.hint;
  return {
    ...c,
    course,
    prize,
    track: fixedTrack ?? c.track,
    left: song ? 4 - song : 8 - count,
  };
}

export function applyPracticeDetails(
  s: GameState,
  flag: Flag | "",
  details: PracticeDetails,
) {
  const { spin } = s;
  if (!debugBuild || !spin?.forced || spin.stopped.length) return false;
  if (flag === "boost" && spin.event === "boost") {
    if (details.boost !== undefined && !within(details.boost, maxStageGames))
      return false;
    const phase = details.boostPhase ?? "first";
    if (!phase || !validBoostPhase(phase)) return false;
    const drawn = spin.boostTalk;
    spin.boostView = phase === "miss" ? "first" : phase;
    // The stage chosen here has its own conversations.
    settleScenery(s);
    chooseTalk(s);
    if (phase !== "stage") spin.boostTalk = details.boostTalk || drawn;
    if (phase === "miss") delete spin.boost;
    else spin.boost = details.boost ?? maxStageGames;
    if (details.boostEnd) spin.cue = practiceStart();
    return true;
  }
  if (spin.event !== "prelude") return false;
  if (
    (details.game !== undefined && !within(details.game, 16)) ||
    (details.songGame !== undefined &&
      details.songGame !== 0 &&
      !within(details.songGame, 3))
  )
    return false;
  const cue = configure(
    spin.cue ?? { track: "duo", left: 3, prize: "cz" },
    details,
  );
  if (!validCue(cue)) return false;
  spin.cue = cue;
  return true;
}
