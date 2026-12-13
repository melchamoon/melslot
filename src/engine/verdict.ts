import { inPractice } from "./practice.ts";
import { isBonus } from "./rules.ts";
import { isHoldStory } from "./hold-story.ts";
import type { BonusNotice, Clip, GameState, Spin, Verdict } from "./types.ts";

type Win = Extract<Verdict, { won: true }>;
// A return to upper RUSH without a bonus is a success card only.
export function alignsReels(verdict: Verdict | null | undefined) {
  return !!verdict?.won && verdict.kind !== "upper";
}
// Only a new bonus earns a screen and a jingle. Neither entering a CZ
// nor returning straight to upper AT is itself a bonus.
export function isBonusNotice(
  verdict: Verdict | null | undefined,
): verdict is BonusNotice {
  return (
    !!verdict?.won &&
    (verdict.kind === "judge" ||
      verdict.kind === "opening" ||
      verdict.kind === "legend" ||
      isBonus(verdict.kind))
  );
}

type Contest = Extract<Verdict, { won: false }>["kind"];

// Capture the last actual challenge before settlement changes the zone.
// A plain miss, the start of HOLD and interrupted challenges never qualify.
export function finalContest(s: GameState, spin: Spin): Contest | null {
  if (spin.event) return null;
  if (s.mode === "normal" && s.cue?.left === 1 && !inPractice(s.cue))
    return "song";
  if (s.mode === "cz" && s.left === 1) return s.high ? "high" : "cz";
  if (s.mode === "extra" && s.left === 1) return "extra";
  if (s.mode === "rush" && spin.rush?.final) return "hold";
  return null;
}

export function checkedAward(kind: Win["kind"], clip: Clip | ""): Win | null {
  if (
    (kind === "judge" && clip === "bonus") ||
    (clip === "session" && ["cz", "high", "extra"].includes(kind)) ||
    ((kind === "opening" || kind === "upper") && clip === "live") ||
    (kind === "legend" && (clip === "legend" || clip === "finale")) ||
    (isBonus(kind) && clip === kind) ||
    (kind === "blue" && clip === "premium") ||
    (kind === "double" && clip === "countdown")
  )
    return { won: true, kind, clip };
  return null;
}

// A win must be a newly settled prize. Matching both the zone and the
// one-shot clip excludes ongoing bonus games, RUSH returns and opening teasers.
export function winningVerdict(s: GameState): Win | null {
  const { mode, bonusType, lastClip: clip } = s;
  if (mode === "rush" && s.judge?.step === "win")
    return checkedAward("judge", clip);
  if (mode === "rush" && s.upper) return checkedAward("upper", clip);
  if (mode === "cz") return checkedAward(s.high ? "high" : "cz", clip);
  if (mode === "extra" || mode === "legend") return checkedAward(mode, clip);
  if (mode === "bonus" && (bonusType === "opening" || isBonus(bonusType)))
    return checkedAward(bonusType, clip);
  return null;
}
export function settleVerdict(
  s: GameState,
  kind: Contest | null,
  stamp: boolean,
): Verdict | null {
  const won = winningVerdict(s);
  if (won || !kind) return won;
  if (
    kind === "song" &&
    s.cue?.course?.continued === "retry" &&
    inPractice(s.cue)
  )
    return { won: false, kind, continued: true };
  if (kind !== "hold" && s.mode !== "normal") return null;
  if (kind === "song" && stamp) return { won: false, kind, stamp: true };
  return { won: false, kind };
}

// Never trust a clip or a dictionary key in an imported save. A displayed
// verdict belongs to the *previous* game, whose zone may already have changed.
function readVerdict(value: Verdict | null | undefined): Verdict | null {
  if (!value || typeof value.kind !== "string") return null;
  const { kind, won } = value;
  if (typeof won !== "boolean") return null;
  if (!won && kind === "hold" && isHoldStory(value.story))
    return { won, kind, story: value.story };
  if (!won && kind === "song") {
    if (value.continued === true) return { won, kind, continued: true };
    if (value.stamp === true) return { won, kind, stamp: true };
  }
  if (!won && ["song", "cz", "high", "extra", "hold"].includes(kind))
    return { won, kind };
  if (!won || typeof value.clip !== "string") return null;
  const win = checkedAward(kind, value.clip);
  if (win && (kind === "judge" || isBonus(kind)) && isHoldStory(value.story)) {
    win.story = value.story;
    if (win.story === "unison" && value.guaranteed === true)
      win.guaranteed = true;
  }
  return win;
}

// Migrate only an unconsumed cue for the same prize. Older releases also
// used "session" for near misses; the settled state must still match.
function oldTarget({ kind }: Win) {
  if (kind === "double" || kind === "episode") return "double";
  if (kind === "blue") return "blue";
  if (kind === "bonus" || kind === "premium") return "red";
  return "session";
}

// Only an accepted lever replaces the displayed result. A pending verdict
// from the next settlement may coexist with it, even for back-to-back wins.
export function showVerdict(s: GameState, active: Verdict | null) {
  const bonus = isBonusNotice(active);
  s.bonusNotice = bonus ? active : null;
  s.resultNotice = bonus ? null : active;
}

export function restoreVerdict(s: GameState, saved: GameState) {
  // In-flight saves (including older versions) already have the result.
  // Settled cards are independent of the new mode and any pending verdict.
  const active = readVerdict(saved.spin?.verdict);
  if (saved.spin) showVerdict(s, active);
  else {
    const bonus = readVerdict(saved.bonusNotice);
    const result = readVerdict(saved.resultNotice);
    s.bonusNotice = s.games && isBonusNotice(bonus) ? bonus : null;
    s.resultNotice = s.games && !isBonusNotice(result) ? result : null;
  }
  const pending = readVerdict(s.verdict);
  s.verdict = null;
  if (saved.spin) {
    if (s.spin) {
      if (active) s.spin.verdict = active;
      else delete s.spin.verdict;
    }
    return;
  }
  const win = winningVerdict(s);
  const old = Reflect.get(saved, "pendingReveal");
  if (win) {
    if (
      (pending?.won &&
        win.kind === pending.kind &&
        win.clip === pending.clip) ||
      (!("verdict" in saved) && alignsReels(win) && old === oldTarget(win))
    )
      s.verdict = pending?.won ? pending : win;
    return;
  }
  if (
    pending &&
    !pending.won &&
    s.games &&
    (pending.kind === "hold"
      ? s.mode === "rush" || s.mode === "normal"
      : s.mode === "normal")
  )
    s.verdict = pending;
}
