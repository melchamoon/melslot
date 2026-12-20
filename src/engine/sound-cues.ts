import { storyRates } from "./st-trigger.ts";
import { revivalRates } from "./story-lights.ts";
import { cutSounds } from "../sample-bank.ts";
import { awardAmountTier } from "./award-amount.ts";
import { currentLegend } from "./legend.ts";
import { announcedVictory, enteringStory } from "./hold-story.ts";
import { leftVictory, leftVictoryRole } from "./reels.ts";
import { inPractice } from "./practice.ts";
import type { Cue, GameState, Spin } from "./types.ts";

// Play a completed line on the third stop, even if it ends the bonus.
// Decorative alignments on the following lever are independent.
export function payoutCue(s: GameState, spin: Spin) {
  const { role, stopped } = spin;
  if (s.spin || stopped.length !== 3 || role !== s.lastRole) return "";
  if (role === "replay") {
    // The failure card's replay sounds the same on either rematch outcome.
    const rematch = spin.rush?.final && spin.verdict?.kind === "hold";
    return s.replay && (!s.verdict || rematch) ? "replay" : "";
  }
  if (!s.pay) return "";
  if (role === "chance" || role === "strong") return "session";
  return role === "bell" || role === "cherry" || role === "melon" ? role : "";
}

// On the closing stop the amount moves to the result card. Compare
// totals only across a successful input, never while drawing that card.
export function blueTotal(s: GameState) {
  const current = s.amount ?? s.amountResult;
  return current?.kind === "blue" ? current.value : 0;
}
const gainSounds = {
  small: "overlayResultSmallB",
  medium: "overlayResultMediumB",
  large: "overlayResultLargeB",
} as const;

export function gainResultSound(added: number) {
  return added <= 0 ? "" : gainSounds[awardAmountTier(added)];
}

export function blueGainCue(s: GameState, previous: number) {
  const added = blueTotal(s) - previous;
  if (added <= 0) return "";
  if (!s.amount || s.spin) return "";
  return gainResultSound(added);
}

// Confirm the settled addition against the wager that earned it. The
// seventh lamp can already be in BONUS, with the full total on the LCD.
export function driveGainCue(s: GameState, spin: Spin) {
  const amount = spin.value;
  if (
    s.spin ||
    spin.stopped.length !== 3 ||
    !currentLegend(s) ||
    s.bonusNotice ||
    s.bonusResult ||
    s.verdict ||
    amount == null ||
    amount <= 0 ||
    s.legend?.value !== amount
  )
    return "";
  return gainResultSound(amount);
}

export function victoryCue(s: GameState, spin: Spin) {
  const prior = s.resultNotice;
  if (s.bonusResult || s.bonusNotice || (prior && (prior.won || !prior.story)))
    return "";
  if (spin.rush?.hold?.guaranteed && leftVictoryRole(spin.role))
    return spin.stopped.at(-1) === 0 && leftVictory(s, spin) ? "rise" : "";
  return spin.stopped.length === 3 &&
    announcedVictory(s.hold) &&
    enteringStory(s) === "unison"
    ? "rise"
    : "";
}

// Take 30% of secured rights. Balance red misses against those wins,
// including later conversions on the failure lever and the revival attack.
function redChance(s: GameState) {
  const rates = storyRates(s);
  const { lost, loss } = revivalRates(rates);
  const q = rates.upgrade;
  const late = q + (1 - q) * loss * q;
  const win = 0.3;
  if (s.spin?.rush?.right || !lost) return win;
  return Math.min(1, (win * (1 - lost)) / (lost * (3 - 4 * late)));
}

// Called once on the actual lever. Rendering and reload never draw a cut.
export function finalLeverCue(s: GameState, random: () => number) {
  const h = s.hold;
  if (
    s.mode !== "rush" ||
    !h?.story ||
    h.left !== 1 ||
    !s.spin?.rush?.final ||
    s.spin.stopped.length ||
    s.spin.verdict
  )
    return undefined;
  const face = { count: "drum", answer: "string", unison: "duo" } as const;
  const color = h.pursuit
    ? "red"
    : (h.cutIn ?? (random() < redChance(s) ? "red" : "normal"));
  const sound = h.pursuit
    ? h.move === 9
      ? "overlayResultRainbowA"
      : "overlayResultMediumA"
    : cutSounds[color];
  return { color, face: face[h.story], sound } as const;
}

// Compare the current row before and after this stop. Restored lamps,
// a checkpoint and a previous row carried into guitar practice are silent.
const practiceSounds = ["", "skillUp", "fullCombo", "excellent"] as const;
export function practiceCue(s: GameState, before?: Cue) {
  const next = s.cue;
  if (
    s.mode !== "normal" ||
    s.spin ||
    s.scene ||
    s.resultNotice ||
    s.verdict ||
    !before?.course ||
    !next?.course ||
    !inPractice(next)
  )
    return "";
  const { marks, target } = next.course;
  return target === before.course.target &&
    marks.length === before.course.marks.length + 1
    ? practiceSounds[marks.at(-1) ?? 0]
    : "";
}
