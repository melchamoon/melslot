import { maxStageGames } from "./engine/boost.ts";
import { flightOver } from "./engine/legend.ts";
import { interruptedPark } from "./engine/park.ts";
import { inPractice, practiceDisplay, validCue } from "./engine/practice.ts";
import { isOmen, pledgeWaiting } from "./engine/pledge.ts";
import type { GameState, SceneHold } from "./engine/types.ts";
import {
  beforeReadout,
  displayedReadout,
  validReadout,
} from "./scene-readout.ts";
import { announcedVictory, isHoldStory } from "./engine/hold-story.ts";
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
    ...(s.pledge && s.spin?.event ? { pledge: true } : {}),
    ...(s.pledge?.omen && s.spin?.event ? { omen: s.pledge.omen } : {}),
    ...(s.hold?.story ? { story: s.hold.story } : {}),
    ...(announcedVictory(s.hold) ? { guaranteed: true } : {}),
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
  // The cherry has settled. Its stage stays, readouts and all, until the
  // lever that starts the promise.
  if (pledgeWaiting(s)) {
    s.scene = before;
    return;
  }
  delete before.readout;
  // The flight keeps its own last picture, also when it only looks over.
  if (flightOver(s)) return;
  const change =
    before.mode !== s.mode ||
    before.phase !== s.phase ||
    s.lastClip === "encore" ||
    (s.mode === "normal" &&
      chapter(before.cue) !== chapter(practiceDisplay(s)));
  if (change) s.scene = before;
}

type SceneStage = Pick<
  GameState,
  | "spin"
  | "hold"
  | "mode"
  | "phase"
  | "since"
  | "upper"
  | "bonusType"
  | "cue"
  | "left"
  | "legend"
  | "message"
> & { practiceNext?: true };
export type SceneView = GameState & SceneStage;

export function displayedScene(s: GameState): SceneView {
  // A flight that only looks over must not differ from one that is.
  if (flightOver(s)) return { ...s, mode: "legend", left: 0, message: "" };
  const old = s.scene;
  if (!old) return s;
  return {
    ...s,
    ...heldStage(s, old),
    ...(old.readout ? displayedReadout(s, old.readout) : {}),
  };
}

function heldStage(s: GameState, old: SceneHold): SceneStage {
  // Derive the practice invitation from the settled game. The outgoing
  // stage still owns its location, music and counters until the lever.
  const practiceNext =
    !s.spin &&
    !s.verdict &&
    !s.pledge &&
    old.mode === "normal" &&
    !old.cue &&
    s.mode === "normal" &&
    s.cue?.course?.target === 8 &&
    s.cue.left === 8 &&
    !s.cue.course.marks.length;
  return {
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
    message: old.mode === "legend" && !old.readout ? s.message : "",
    ...(practiceNext ? { practiceNext: true } : {}),
  };
}

// Display hints are optional. An invalid hint must never invalidate a
// settled wager or restore a scene over an in-flight spin.
export function restoreScene(s: GameState, old?: SceneHold) {
  if (
    !old ||
    !s.games ||
    s.spin ||
    ((s.verdict || pledgeWaiting(s)) &&
      (!old.readout || !validReadout(old.readout, s))) ||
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
    (!(s.verdict?.won || pledgeWaiting(s)) ||
      old.mode !== "normal" ||
      old.cue ||
      !Number.isSafeInteger(old.parkTurn) ||
      old.parkTurn < 2 ||
      old.parkTurn > maxStageGames)
  )
    delete old.parkTurn;
  if (
    old.pledge !== true ||
    old.mode !== "normal" ||
    (old.omen === undefined ? old.cue : !isOmen(old.omen)) ||
    !s.verdict?.won ||
    (s.verdict.kind !== (old.omen ? "opening" : "judge") &&
      s.verdict.kind !== "legend")
  )
    delete old.pledge;
  if (!old.pledge) delete old.omen;
  // A display hint may repeat a public ST story, never invent one.
  if (
    old.mode !== "rush" ||
    !old.phase ||
    !isHoldStory(old.story) ||
    old.story !== s.verdict?.story
  )
    delete old.story;
  if (!old.story || !s.verdict?.guaranteed || old.guaranteed !== true)
    delete old.guaranteed;
  if (
    !s.verdict ||
    !questionKind(s, old) ||
    typeof old.hotQuestion !== "boolean"
  )
    delete old.hotQuestion;
  if (s.verdict) s.scene = old;
  else holdScene(s, old);
}
