import { interruptedPark } from "./engine/park.ts";
import { inPractice, practiceDisplay, validCue } from "./engine/practice.ts";
import type { GameState, SceneHold } from "./engine/types.ts";
import { deferredMovie } from "./intro-clip.ts";
import { beforeReadout, validReadout, hideResult } from "./scene-readout.ts";
import { place } from "./story.ts";
import { isHoldStory } from "./engine/hold-story.ts";

const storyLevels = { 2: 1, 3: 2, 4: 3, 5: 4 } as const;

// Preserve only the LCD's outgoing scene. No balance, draw or input from
// this record is ever restored to the engine, including after an import.
export function beforeSettlement(s: GameState): SceneHold {
  const { mode, phase, since, upper, bonusType, left } = s;
  const cue = practiceDisplay(s);
  const parkTurn = interruptedPark(s);
  return {
    mode,
    phase,
    since,
    upper,
    bonusType,
    left,
    readout: beforeReadout(s),
    ...(cue ? { cue } : {}),
    ...(parkTurn ? { parkTurn } : {}),
    ...(s.hold?.story ? { story: s.hold.story } : {}),
    ...(s.hold?.guaranteed ? { guaranteed: true } : {}),
    ...(s.hold?.story && s.hold.left === 1
      ? { storyLevel: storyLevels[s.hold.total ?? 2] }
      : {}),
    ...(s.legend ? { legend: s.legend } : {}),
  };
}

function chapter(cue: GameState["cue"] | undefined) {
  return !cue ? "" : inPractice(cue) ? cue.course?.target : cue.track;
}

// An 8G/16G checkpoint is already on the LCD during that spin. Compare
// against the displayed course, not the engine's pre-settlement cue.
export function holdScene(s: GameState, before: SceneHold) {
  if (s.verdict) {
    s.scene = before;
    return;
  }
  if (s.lastClip && !deferredMovie(s.lastClip)) return;
  delete before.readout;
  const change =
    before.mode !== s.mode ||
    before.phase !== s.phase ||
    s.lastClip === "encore" ||
    (s.mode === "normal" &&
      (chapter(before.cue) !== chapter(s.cue) ||
        (!s.cue && place(before) !== place(s))));
  if (change) s.scene = before;
}

export function displayedScene(s: GameState): GameState {
  const old = s.scene;
  if (!old) return s;
  const view: GameState = {
    ...s,
    spin: null,
    attack: null,
    hold: null,
    mode: old.mode,
    phase: old.phase,
    since: old.since,
    upper: old.upper,
    bonusType: old.bonusType,
    cue: old.cue ?? null,
    left: old.readout ? Math.max(0, old.left - 1) : 0,
    legend: old.legend ?? null,
    message: old.mode === "legend" && !old.readout ? s.message : "",
  };
  if (old.readout) hideResult(view, old.readout);
  return view;
}

// Older files have no hold. An invalid display hint must never invalidate
// a settled wager or restore a scene over an in-flight spin.
export function restoreScene(s: GameState, old?: SceneHold) {
  if (
    !old ||
    !s.games ||
    s.spin ||
    (s.attack && !s.verdict) ||
    (s.verdict && (!old.readout || !validReadout(old.readout, s))) ||
    !["normal", "cz", "extra", "rush", "bonus", "legend"].includes(old.mode) ||
    !["", "intro", "main", "st"].includes(old.phase) ||
    ![
      "",
      "opening",
      "legend",
      "bonus",
      "blue",
      "double",
      "premium",
      "episode",
    ].includes(old.bonusType) ||
    typeof old.upper !== "boolean" ||
    !Number.isSafeInteger(old.since) ||
    old.since < 0 ||
    !Number.isSafeInteger(old.left) ||
    old.left < 0 ||
    !validCue(old.cue) ||
    (old.cue && old.mode !== "normal")
  )
    return;
  if (old.legend) {
    const { total, gains, value, plus } = old.legend;
    if (
      old.bonusType !== "legend" ||
      typeof plus !== "boolean" ||
      ![total, gains, value].every((n) => Number.isSafeInteger(n) && n >= 0)
    )
      return;
  }
  if (
    old.parkTurn !== undefined &&
    (!s.verdict?.won ||
      old.mode !== "normal" ||
      old.cue ||
      !Number.isSafeInteger(old.parkTurn) ||
      old.parkTurn < 2 ||
      old.parkTurn > 32)
  )
    delete old.parkTurn;
  // A display hint may repeat a public ST story, never invent one.
  if (
    old.mode !== "rush" ||
    old.phase !== "st" ||
    !isHoldStory(old.story) ||
    old.story !== s.verdict?.story
  )
    delete old.story;
  if (
    old.story !== "unison" ||
    !s.verdict?.guaranteed ||
    old.guaranteed !== true
  )
    delete old.guaranteed;
  if (
    !old.story ||
    !old.storyLevel ||
    !Object.values(storyLevels).includes(old.storyLevel)
  )
    delete old.storyLevel;
  holdScene(s, old);
}
