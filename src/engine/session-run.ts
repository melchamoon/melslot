import { driveRate, levelOf } from "../skills/progress.ts";
import { bonusSetting } from "./settings.ts";
import { activeCeiling } from "./ceiling.ts";
import { rareRole } from "./rules.ts";
import type { CZPreset } from "./session-cz.ts";
import type { GameState, Outcome, Random, Role, Verdict } from "./types.ts";

export const sections = ["ドラム", "ギター", "掛け合い", "ユニゾン"] as const;
export const festivalSections = [
  "和太鼓",
  "三味線",
  "掛け合い",
  "合奏",
] as const;
export function sessionEntry(v: Verdict | null | undefined) {
  return (
    !!v?.won && (v.kind === "extra" || v.kind === "cz" || v.kind === "high")
  );
}

export interface SessionRun {
  part: number;
  clear: boolean;
  locked: boolean;
  drive: boolean;
}

// Eight attempts plus paying extensions. Calibrated against the previous
// 8-spin draw for each setting, including the last game's rare-role guarantee.
const rates = {
  // Match the old 10-game festival including its last-game revival.
  extra: [0.48348, 0.488892, 0.493461, 0.501547, 0.506592, 0.462257, 0.443525],
  // Settings 1 to 7 are tuned to meet the payout targets in docs/balance.md.
  cz: [0, 0.366, 0.369, 0.369, 0.372, 0.366, 0.322, 0.39],
  high: [0, 0.56433, 0.5704, 0.57554, 0.58464, 0.59033, 0.54063, 0.51546],
};

/** Takes the role as the draws see it. Only a common bell arrives as a bell. */
export function drawSection(
  s: GameState,
  role: Role,
  rng: Random,
  preset?: CZPreset,
): Outcome {
  const prev = s.run;
  const last = sections.length - 1;
  const forced = preset?.result;
  const part =
    forced === "now"
      ? last
      : (preset?.part ??
        (prev ? Math.min(last, prev.part + Number(prev.clear)) : 0));
  const run: SessionRun = {
    part,
    clear: false,
    locked: prev?.locked ?? false,
    drive: prev?.drive ?? false,
  };
  s.run = run;
  const festival = s.mode === "extra";
  if (!festival && s.since + 1 >= activeCeiling(s)) {
    run.clear = true;
    return s.setting === 0 || run.drive ? "legend" : "pass";
  }
  if (forced === "miss") return "";
  if (forced === "now") {
    run.clear = true;
    return "pass";
  }
  // A natural extension or a guarantee earned from a rare role takes priority.
  // Once the shrine intervenes, clear one part per lever through the unison.
  if (
    !festival &&
    !s.left &&
    s.shrine?.step === "blessed" &&
    (s.shrine.rescuing || (role === "miss" && !run.locked))
  ) {
    s.shrine.rescuing = true;
    run.clear = true;
    return part === last ? "judge" : "";
  }
  const middle = role === "middleCherry";
  const rare = middle || rareRole(role);
  if ((festival || s.setting !== 0) && rare) {
    if (middle && (festival || rng() < driveRate(s, true))) run.drive = true;
    if (middle || role === "strong" || rng() < 0.25) run.locked = true;
  }
  const raw =
    (festival
      ? rates.extra[bonusSetting(s.setting) - 1]
      : rates[s.high ? "high" : "cz"][s.setting]) +
    (role === "bell" || role === "replay" ? 0.12 : 0);
  const floor = prev ? 0 : [0, 0.6, 0.8, 1][levelOf(s, "openingBreak")];
  const extra = festival
    ? [0, 0.03, 0.06, 0.1][levelOf(s, "festivalBoost")]
    : 0;
  const chance = Math.min(1, Math.max(raw + extra, floor));
  run.clear =
    floor === 1 ||
    run.locked ||
    rare ||
    ((s.left > 0 || role !== "miss") && rng() < chance);
  if (part !== last) return "";
  if (!festival && s.setting === 0) run.clear = false;
  return run.clear ? (run.drive ? "legend" : "pass") : "";
}

export function restoreRun(s: GameState, saved: GameState) {
  const r = saved.run;
  if (!r) {
    if (
      (s.mode === "extra" || s.mode === "cz") &&
      s.spin &&
      !s.spin.idle &&
      !sessionEntry(s.spin.verdict)
    ) {
      const clear = !!s.spin.signal;
      s.run = { part: clear ? 3 : 0, clear, locked: false, drive: false };
    }
    return;
  }
  if (
    !Number.isInteger(r.part) ||
    r.part < 0 ||
    r.part >= sections.length ||
    typeof r.clear !== "boolean" ||
    typeof r.locked !== "boolean" ||
    typeof r.drive !== "boolean" ||
    (r.drive && !r.locked)
  )
    throw Error("invalid session progress");
  s.run = { part: r.part, clear: r.clear, locked: r.locked, drive: r.drive };
}
