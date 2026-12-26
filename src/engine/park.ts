import { levelOf } from "../skills/progress.ts";
import { standardSetting, settingZeroNormalScale } from "./settings.ts";
import { normalCeiling } from "./ceiling.ts";
import {
  boostDuration,
  maxStageGames,
  nextBoostPhase,
  stageLengths,
} from "./boost.ts";
import { entersShrinePark } from "./shrine.ts";
import { sessionOrigin } from "./session-origin.ts";
import { clearZone } from "./zone.ts";
import { highRoll, practiceEntry, validCue } from "./practice.ts";
import { rareRole } from "./rules.ts";
import { countStamp, drawFullStamp, stampCapacity } from "./stamp.ts";
import type { Cue, GameState, Random, Spin } from "./types.ts";

export const parkGates = [1, 101, 251, 401, 601] as const;
type Gate = (typeof parkGates)[number];
export type ParkTone = "normal" | "red" | "special";

export interface ParkPreset {
  gate: Gate;
  left: number;
  destination: "auto" | "normal" | "practice" | "cz" | "high";
  tone: "auto" | ParkTone;
}

export interface Park {
  gate: Gate;
  total: number;
  left: number;
  cue: Cue | null;
  tone: ParkTone;
  line: number;
  gap: 0 | 1 | 2;
  // A rare role speaks in red, even in a pause. Its lamp may be missed, so
  // the settled screen cannot read it from the reels.
  rare?: true;
  // The first visit after a reset stays on the daily screen. Its draws and
  // its way to the practice are those of any other visit.
  hidden?: true;
}

// Only the current line is public. Never infer the destination or remaining
// length from a displayed counter. Keep the last line through BET and reload.
export function parkDisplay(
  s: Pick<GameState, "mode" | "spin" | "scene" | "park" | "pledge">,
) {
  if (s.mode !== "normal") return null;
  // A direct award interrupts the visit. Keep the park behind the
  // suspense overlay without replaying the previous character's line.
  const interrupted =
    s.spin || s.pledge?.parkTurn ? interruptedPark(s) : s.scene?.parkTurn;
  if (interrupted)
    return { quiet: true, tone: "normal" as const, line: 0, turn: interrupted };
  const p = s.spin ? s.spin.park : s.park;
  if (!p || p.hidden) return null;
  const special = p.tone === "special";
  const red = !special && !!p.rare;
  return {
    quiet: !!p.gap && !red,
    tone: special ? p.tone : red ? ("red" as const) : ("normal" as const),
    line: red ? (p.line + p.gap) % 8 : p.line,
    turn: p.total - p.left + (s.spin ? 1 : 0),
  };
}

export function interruptedPark(
  s: Pick<GameState, "mode" | "park" | "spin" | "pledge">,
) {
  if (s.pledge?.parkTurn) return s.pledge.parkTurn;
  // A visit goes on as usual in the game that decides an omen.
  if (s.spin?.omen) return undefined;
  const p = s.park;
  const event = s.spin?.pledge ?? s.spin?.event;
  if (!event || ["boost", "stamp", "prelude", "hold"].includes(event))
    return undefined;
  return p?.left && !p.hidden && s.mode === "normal"
    ? p.total - p.left + 1
    : undefined;
}

const cards = { 1: 0.047, 101: 0.098, 251: 0.204, 401: 0.098, 601: 0.047 };

// Practice rates by setting. 101G and 401G keep the former setting curve.
const gateRates: Record<Gate, readonly number[]> = {
  1: [0.5, 0.5, 0.5, 0.5, 0.5, 0.5],
  101: [0.33, 0.335, 0.34, 0.36, 0.38, 0.4],
  251: [0.66, 0.66, 0.66, 0.66, 0.66, 0.66],
  401: [0.33, 0.356, 0.447, 0.521, 0.609, 0.8],
  601: [0.66, 0.66, 0.66, 0.66, 0.66, 0.66],
};
function parkRate(g: Gate, setting: GameState["setting"]) {
  return (
    gateRates[g][standardSetting(setting) - 1] *
    (setting === 0 ? settingZeroNormalScale : 1)
  );
}

function entryCue(
  s: GameState,
  gate: Gate,
  rng: Random,
  chance: number,
  destination: ParkPreset["destination"] = "auto",
) {
  if (destination === "normal") return null;
  if (destination !== "auto") {
    return practiceEntry(
      destination === "practice" ? "" : destination,
      false,
      rng,
      levelOf(s, "extraPractice"),
    );
  }
  if (rng() >= chance + 0.05 * levelOf(s, "parkPromise")) return null;
  // The lamps decide the session after the visit.
  return practiceEntry(
    "",
    s.stamps === null && rng() < cards[gate],
    rng,
    levelOf(s, "extraPractice"),
  );
}

// Only a fresh rare role or the 12th stamp can upgrade a sealed route.
// A missed upgrade never cancels or delays a previously awarded practice.
function promote(
  s: GameState,
  cue: Cue | null,
  prize: Cue["prize"],
  rng: Random,
): Cue {
  if (!cue)
    return practiceEntry(prize, false, rng, levelOf(s, "extraPractice"));
  if (!prize) return cue;
  const course = cue.course!;
  return {
    ...cue,
    prize: cue.prize ? "high" : prize,
    course: course.route === "retry" ? { ...course, route: "short" } : course,
  };
}

// The middle band only makes sure that someone speaks. Red words are shown
// for a rare role, and changing the bands would shift every later draw.
function toneFor(hit: boolean, left: number, r: number): ParkTone {
  // Both branches have a nonzero chance of every line, even on the last spin.
  const n = r / (left === 1 ? 4 : left <= 5 ? 2 : 1);
  if (n < (hit ? 0.005 : 0.0005)) return "special";
  return n < (hit ? 0.023 : 0.0045) ? "red" : "normal";
}
function pause(previous: Park | null, tone: ParkTone, left: number) {
  if (!previous || left <= 2 || tone !== "normal") return 0;
  if (previous.gap === 0) return 1;
  return previous.gap === 1 && previous.line % 2 ? 2 : 0;
}
function nextLine(previous: Park | null, tone: ParkTone, r: number) {
  if (!previous || previous.tone !== tone) return Math.floor(r * 8);
  // There are eight normal and red lines, and two special lines by parity.
  const skip = tone === "special" ? 1 : 1 + Math.floor(r * 7);
  return (previous.line + skip) % 8;
}

export function parkDraw(
  s: GameState,
  spin: Spin,
  rng: Random,
  rates: { high: number },
  preset?: ParkPreset,
  skipGate = false,
) {
  const previous = s.park?.left ? s.park : null;
  const g = s.since + 1;
  // A manually selected daily venue gets its first lever before a scheduled visit.
  const visit = entersShrinePark(s);
  if (skipGate && !previous && !preset && !visit) return false;
  // A local flag at the first lever previews its own scene. A real wager,
  // including a rare role, always enters the park unless it has a direct hit.
  if (
    !previous &&
    !preset &&
    g === 1 &&
    ((spin.forced && !spin.sessionOrigin) ||
      (s.forced && (s.boostView || s.stamps !== null)))
  )
    return false;
  const gate =
    previous?.gate ??
    preset?.gate ??
    (visit ? 101 : parkGates.find((n) => n === g));
  if (!gate) return false;
  const total =
    previous?.total ??
    (preset ? previewLength(preset.left) : boostDuration(rng()));
  const left = previous?.left ?? preset?.left ?? total;
  let cue = previous
    ? previous.cue
    : entryCue(s, gate, rng, parkRate(gate, s.setting), preset?.destination);
  // A destination chosen in the debug menu is not upgraded by its own role.
  const rare =
    preset && preset.destination !== "auto"
      ? null
      : highRoll(spin.role, rng, s.setting);
  if (rare !== null) {
    const prize = rare ? (rng() < rates.high ? "high" : "cz") : "";
    cue = promote(s, cue, prize, rng);
  }
  let stamps = countStamp(s.stamps, spin.role);
  if (stamps === stampCapacity && stamps !== s.stamps) {
    cue = promote(s, cue, drawFullStamp(s.setting, rng) ? "cz" : "", rng);
    stamps = null;
  }
  if (left === 1 && !cue && s.shrine?.step === "blessed")
    cue = practiceEntry("", false, rng, levelOf(s, "extraPractice"));
  const tone =
    preset && preset.tone !== "auto"
      ? preset.tone
      : toneFor(!!cue, left, rng());
  const gap = pause(previous, tone, left);
  const line =
    previous && gap ? previous.line : nextLine(previous, tone, rng());
  spin.park = { gate, total, left, cue, tone, line, gap };
  if (rareRole(spin.role)) spin.park.rare = true;
  const hidden = previous
    ? previous.hidden
    : gate === 1 && !preset && !spin.sessionOrigin && !s.liveEnded;
  if (hidden) spin.park.hidden = true;
  spin.boostView = hidden ? hiddenCall(s, spin) : "";
  spin.stamps = stamps;
  return true;
}

// On the daily screen a rare role is answered by the usual invitation, which
// ends in a detour. The practice still follows at the end of the visit.
function hiddenCall(s: GameState, spin: Spin) {
  const phase = nextBoostPhase(s);
  return rareRole(spin.role) && phase !== "second" ? "first" : phase;
}

function previewLength(left: number) {
  return stageLengths.find((n) => n >= left) ?? maxStageGames;
}

export function settlePark(s: GameState, spin: Spin) {
  const p = spin.park;
  s.park = p ? { ...p, left: p.left - 1 } : null;
  if (p) s.boost = 0;
  return p?.left === 1 ? p.cue : (spin.cue ?? null);
}

function validPark(p: Park, running: boolean) {
  return (
    !!p &&
    parkGates.includes(p.gate) &&
    stageLengths.includes(p.total) &&
    Number.isInteger(p.left) &&
    p.left >= (running ? 1 : 0) &&
    p.left <= p.total - (running ? 0 : 1) &&
    [0, 1, 2].includes(p.gap) &&
    [undefined, true].includes(p.rare) &&
    [undefined, true].includes(p.hidden) &&
    (!p.hidden || p.gate === 1) &&
    (!p.gap ||
      (p.tone === "normal" &&
        p.left > (running ? 2 : 1) &&
        p.left < p.total - (running ? 0 : 1))) &&
    Number.isInteger(p.line) &&
    p.line >= 0 &&
    p.line < 8 &&
    ["normal", "red", "special"].includes(p.tone) &&
    (p.cue === null ||
      (validCue(p.cue) && p.cue?.course?.target === 8 && p.cue.left === 8))
  );
}

function committedCue(p: Park, cue: Cue | null) {
  if (p.left || !p.cue) return cue === null;
  return (
    cue?.left === 8 &&
    cue.prize === p.cue.prize &&
    cue.track === p.cue.track &&
    cue.card === p.cue.card &&
    cue.course?.target === 8 &&
    cue.course.route === p.cue.course?.route
  );
}

export function validatePark(s: GameState) {
  const start = (park: Park) =>
    park.gate === 101 && s.shrine?.step === "blessed"
      ? s.shrine.since + 1
      : park.gate;
  const next = s.spin?.park;
  const p = s.park;
  if (
    p !== null &&
    (s.mode !== "normal" ||
      !validPark(p, false) ||
      start(p) + p.total - p.left !== s.since + 1 ||
      !committedCue(p, s.cue))
  )
    throw Error("invalid park");
  if (
    next !== undefined &&
    (s.mode !== "normal" ||
      !validPark(next, true) ||
      start(next) + next.total - next.left !== s.since + 1 ||
      s.cue ||
      s.spin?.cue ||
      s.spin?.event ||
      (!p && !s.spin?.sessionOrigin && next.left !== next.total) ||
      (p?.left &&
        (p.left !== next.left ||
          p.total !== next.total ||
          p.gate !== next.gate ||
          p.hidden !== next.hidden ||
          (p.cue && !next.cue) ||
          (p.cue?.prize && !next.cue?.prize) ||
          (p.cue?.prize === "high" && next.cue?.prize !== "high"))))
  )
    throw Error("invalid park draw");
  if (
    p?.left &&
    s.spin &&
    !s.spin.event &&
    !s.spin.idle &&
    (!s.spin.pledge || s.spin.omen) &&
    !next
  )
    throw Error("missing park draw");
}

// Only the local flag calls this after the wager has passed all guards.
// Retain the outgoing zone for counting the entry and interrupted bonus.
export function enterParkPreview(s: GameState, preset?: ParkPreset) {
  const origin = sessionOrigin(s);
  // The next game of a preview goes on with the visit it has already opened.
  const { park } = s;
  if (
    park &&
    !park.hidden &&
    park.gate === preset?.gate &&
    park.left === preset.left
  )
    return origin;
  s.mode = "normal";
  s.since = preset
    ? preset.gate - 1 + previewLength(preset.left) - preset.left
    : 0;
  s.ceiling = normalCeiling;
  clearZone(s);
  s.live = null;
  s.left = 0;
  s.returning = false;
  return origin;
}
