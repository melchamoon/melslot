import { driveResult } from "./engine/results.ts";
import { interruptedPark } from "./engine/park.ts";
import { inPractice, practiceDisplay, validCue } from "./engine/practice.ts";
import type { GameState, SceneHold } from "./engine/types.ts";
import { deferredMovie } from "./intro-clip.ts";
import { beforeReadout, validReadout, hideResult } from "./scene-readout.ts";
import { place } from "./story.ts";
import { isHoldStory, storyLevel } from "./engine/hold-story.ts";
import { stages } from "./engine/story-lights.ts";
import { bonusTypes, modes, phases } from "./engine/rules.ts";
import { questionRate, questionKind } from "./question-color.ts";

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
      ? { storyLevel: storyLevel(s) }
      : {}),
    ...(s.legend ? { legend: s.legend } : {}),
  };
}

function chapter(cue: GameState["cue"] | undefined) {
  return !cue ? "" : inPractice(cue) ? cue.course?.target : cue.track;
}

function questionColor(
  kind: NonNullable<ReturnType<typeof questionKind>>,
  won: boolean,
) {
  // Use a separate source so the display draw never advances the game RNG.
  return (
    crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32 <
    questionRate(kind, won)
  );
}

// Compare the screen itself. The 8G pass already shows guitar practice,
// but a song stays behind the completed practice board until its first G.
export function holdScene(s: GameState, before: SceneHold) {
  const verdict = s.verdict;
  if (verdict) {
    const kind = questionKind(s, before);
    if (kind) before.hotQuestion ??= questionColor(kind, verdict.won);
    s.scene = before;
    return;
  }
  // An in-session miss can freeze without a held scene or a verdict.
  if (s.czFreeze && (s.mode === "cz" || s.mode === "extra")) {
    const kind = questionKind(s, before);
    if (kind) s.czHotQuestion ??= questionColor(kind, false);
  }
  // A bonus result defers even an immediate clip to the next lever.
  if (
    s.mode !== "finale" &&
    s.lastClip &&
    !s.bonusResult &&
    !deferredMovie(s.lastClip)
  )
    return;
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

// This is derived on every projection, not stored in a save. No prize,
// route or challenge track is exposed on the outgoing screen.
export type SceneView = GameState & { practiceNext?: true };
export function displayedScene(s: GameState): SceneView {
  const old = s.scene;
  if (!old) return s;
  const view: SceneView = {
    ...s,
    spin: null,
    hold: null,
    mode: old.mode,
    phase: old.phase,
    since: old.since,
    upper: old.upper,
    bonusType: old.bonusType,
    cue: old.cue ?? null,
    left: old.readout ? Math.max(0, old.left - 1) : 0,
    legend: old.legend ?? null,
    message:
      old.mode === "legend" && !old.readout && (!driveResult(s) || s.resultBet)
        ? s.message
        : "",
  };
  if (
    !s.spin &&
    !s.verdict &&
    old.mode === "normal" &&
    !old.cue &&
    s.mode === "normal" &&
    s.cue?.course?.target === 8 &&
    s.cue.left === 8 &&
    !s.cue.course.marks.length
  )
    view.practiceNext = true;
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
    (s.verdict && (!old.readout || !validReadout(old.readout, s))) ||
    !modes.includes(old.mode) ||
    !phases.includes(old.phase) ||
    !bonusTypes.includes(old.bonusType) ||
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
    const { total, gains, value } = old.legend;
    if (
      old.bonusType !== "legend" ||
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
    !old.phase ||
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
    !stages.includes(old.storyLevel) ||
    (old.storyLevel === 5 && !s.verdict?.won)
  )
    delete old.storyLevel;
  if (
    !s.verdict ||
    !questionKind(s, old) ||
    typeof old.hotQuestion !== "boolean"
  )
    delete old.hotQuestion;
  // A missing color in an older save displays white, without a new draw.
  if (s.verdict) s.scene = old;
  else holdScene(s, old);
}
