import { openPrologue } from "./settlement.ts";
import { winningVerdict } from "./verdict.ts";
import { withStory } from "./hold-story.ts";
import { debugBuild } from "../build.ts";
import type { GameState, Hold } from "./types.ts";

// Local presets begin from an award that settle() has already paid and only
// move it to a later point of the same live. Each entry owns every field it
// changes, including the presentation of the part it skips.
interface Lineup {
  track: "auto" | GameState["track"];
  skills: number[];
  points: number;
  doubleNext: boolean;
}
export interface RushEntry extends Lineup {
  phase: "opening" | "intro" | "main" | "st";
  upper: boolean;
  left: number;
  hold: Hold | null;
}

// A local preset moves the award before stop() records the shown film and
// before the view reads the stop. Skipped entries then count no gallery film.
let midway: ((s: GameState) => void) | null = null;
export function onMidway(place: (s: GameState) => void) {
  if (debugBuild) midway = place;
}
export function placeMidway(s: GameState) {
  midway?.(s);
}

export function placeTrack(s: GameState, track: Lineup["track"]) {
  if (track !== "auto") s.track = track;
}
function placeLineup(s: GameState, lineup: Lineup) {
  placeTrack(s, lineup.track);
  s.skills = lineup.skills;
  s.points = lineup.points;
  s.doubleNext = lineup.doubleNext;
  s.boxes = [];
}

export function placeRush(s: GameState, entry: RushEntry) {
  if (entry.upper && !s.upper) s.top++;
  s.upper = entry.upper;
  if (entry.phase === "opening") {
    openPrologue(s, entry.upper);
    s.left = entry.left;
    s.verdict = winningVerdict(s);
  } else {
    s.mode = "rush";
    s.bonusType = "";
    s.phase = entry.phase;
    s.left = s.resume = entry.left;
    // Starting mid-ST skips the entry award. Never play its film or caption.
    s.verdict = null;
    s.lastClip = "";
    s.message = "";
  }
  s.hold = entry.hold ? withStory(s, entry.hold) : null;
  s.rematch = null;
  s.accel = s.accelLeft = 0;
  placeLineup(s, entry);
}
