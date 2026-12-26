import { levelOf } from "../skills/progress.ts";
import { isSetting } from "./settings.ts";
import { lastTurn } from "./parody.ts";
import { sections } from "./session-run.ts";
import { amounts, lotteryRole } from "./rules.ts";
import { debugBuild } from "../build.ts";
import { beginRewards } from "./gifts.ts";
import { bonusNames } from "./bonus-names.ts";
import { sevenPositions, symbolAt } from "./reels.ts";
import { validRight, blueRate, doubleRate } from "./judge-right.ts";
import { rushGames } from "./rush.ts";
import type {
  GameState,
  JudgeRight,
  JudgeKind,
  LiveJudge,
  Random,
  Setting,
} from "./types.ts";

export function beginJudge(s: GameState, right: JudgeRight, setting: Setting) {
  s.judge = { ...right, step: "win", setting };
  s.hold = s.rematch = null;
  s.hits++;
  s.chain++;
  s.bonusType = "";
  s.resume =
    s.phase === "intro"
      ? rushGames.main
      : s.phase === "st"
        ? rushGames.st
        : s.left - 1;
  return s.judge;
}

function result(judge: LiveJudge, s: GameState, roll: number): JudgeKind {
  if (judge.skillSeven === "blue") return "blue";
  const { setting } = judge;
  const base = blueRate(setting, s.upper);
  const blue =
    judge.boost === 2
      ? 0.4
      : judge.boost
        ? 0.25
        : Math.max(base, [0, 0.075, 0.09, 0.11][levelOf(s, "blue7Up")]);
  if (judge.skillSeven !== "red" && roll < blue) return "blue";
  // Upgrades take from single reds. A guaranteed red never rolls a blue.
  const double = Math.max(
    doubleRate(setting) - base,
    [0, 0.52, 0.57, 0.62][levelOf(s, "red7Double")],
  );
  const cutoff =
    judge.skillSeven === "red"
      ? double
      : blue === base && !levelOf(s, "red7Double")
        ? doubleRate(setting)
        : blue + double;
  return judge.floor === "double" || roll < cutoff ? "double" : "bonus";
}

function sevenAmount(kind: JudgeKind) {
  return kind === "blue" ? 0 : amounts[kind];
}

/** The confirmed card of a win that LIVE JUDGE will decide. */
export function announcesJudge(s: Pick<GameState, "judge" | "bonusNotice">) {
  return s.judge?.step === "win" && !!s.bonusNotice;
}
/** The card has been played out. The next lever opens LIVE JUDGE. */
export function awaitsJudge(s: GameState) {
  return announcesJudge(s) && !s.spin;
}
// Like the lever that decides the seven, this one neither wagers nor spins.
// A replay from the confirmation game waits for the next real game.
export function openJudge(s: GameState) {
  if (!s.judge || !awaitsJudge(s)) return false;
  s.judge.step = "ready";
  delete s.parody;
  s.bonusNotice = null;
  delete s.premiere;
  s.bet = false;
  s.pay = 0;
  s.common = false;
  s.lastRole = "";
  s.lastClip = "";
  s.message = "";
  return true;
}

// LIVE JUDGE used to spend a game of its own. A save from the middle of that
// game goes on from the call for the lever, with the win it held.
export function upgradeJudge(s: GameState) {
  const judge: { step: string } | null = s.judge;
  if (judge?.step !== "live") return;
  judge.step = "ready";
  s.spin = null;
  s.bet = false;
}

// Only the lever on the call of LIVE JUDGE can enter here. This lever
// neither wagers nor spins; a replay from the preceding round survives it.
export function decideJudge(
  s: GameState,
  rng: Random = Math.random,
  force?: JudgeKind,
) {
  const judge = s.judge;
  if (!judge || judge.step !== "ready" || s.spin || s.bet) return false;
  if (judge.drive) {
    s.judge = null;
    s.pay = 0;
    s.common = false;
    s.lastRole = "";
    return true;
  }
  const setting = judge.setting;
  const requested =
    debugBuild && (force === "bonus" || force === "double" || force === "blue")
      ? force
      : null;
  const kind = judge.redOnly
    ? "bonus"
    : !judge.skillSeven &&
        requested &&
        !(requested === "bonus" && judge.floor === "double")
      ? requested
      : result(judge, s, rng());
  delete judge.skillSeven;
  delete judge.redOnly;
  judge.kind = kind;
  judge.step = "seven";
  s.mode = "bonus";
  if (s.phase === "intro") s.phase = "main";
  s.bonusType = kind;
  s.left = sevenAmount(kind);
  beginRewards(s);
  s.lastClip = kind;
  s.message = "";
  const row = s.history[0];
  if (row?.label === "ボーナス確定！") row.label = bonusNames[kind];
  s.pay = 0;
  s.common = false;
  s.lastRole = "";
  s.positions = sevenPositions(kind);
  s.centers = s.positions.map((p, i) => symbolAt(i, p));
  const meter = s.meters[setting];
  if (meter?.judging) {
    meter.judging--;
    meter[kind === "bonus" ? "red" : kind]++;
  }
  return true;
}

export function validJudge(s: GameState) {
  const j = s.judge;
  const spin = s.spin;
  if (
    spin?.event === "judge" &&
    !spin.forced &&
    spin.skillFlag !== "flagRed7" &&
    spin.skillFlag !== "flagBlue7" &&
    !s.pledge &&
    !(
      s.shrine?.step === "blessed" &&
      s.mode === "cz" &&
      !s.left &&
      spin.signal &&
      (s.shrine.rescuing || lotteryRole(spin) === "miss") &&
      s.run?.part === sections.length - 1 &&
      s.run.clear &&
      !s.run.locked
    ) &&
    !(
      s.mode === "cz" &&
      s.parody?.route === "session" &&
      lastTurn(s.parody) &&
      s.run?.part === sections.length - 1 &&
      s.run.locked &&
      s.run.clear &&
      !s.run.drive
    )
  )
    return false;
  if (
    (j || s.amount) &&
    spin &&
    (spin.role === "premium" ||
      spin.event ||
      spin.rush ||
      spin.points ||
      spin.cue ||
      (spin.nav && !spin.forced))
  )
    return false;
  if (j?.drive === true) {
    const legend = s.legend;
    if (
      !["win", "ready"].includes(j.step) ||
      j.kind !== undefined ||
      j.floor !== "double" ||
      j.middle !== undefined ||
      j.boost !== undefined ||
      !Object.keys(j).every((k) =>
        ["drive", "floor", "step", "setting"].includes(k),
      ) ||
      !isSetting(j.setting) ||
      s.mode !== "legend" ||
      s.bonusType !== "legend" ||
      !legend ||
      legend.total ||
      legend.value ||
      legend.gains ||
      !legend.climb ||
      legend.climb.turn ||
      s.hold ||
      s.rematch ||
      s.amount ||
      s.amountResult ||
      Object.values(s.meters).some((meter) => meter.judging)
    )
      return false;
    return validJudgeStep(s, j.step, "legend");
  }
  if (!j)
    return (
      j === null &&
      !Object.values(s.meters).some((meter) => meter.judging) &&
      s.bonusNotice?.kind !== "judge" &&
      s.verdict?.kind !== "judge"
    );
  if (
    !validRight(j) ||
    (j.skillSeven !== undefined &&
      (j.step === "seven" ||
        j.redOnly ||
        (j.skillSeven === "red"
          ? !levelOf(s, "flagRed7")
          : j.skillSeven !== "blue" || !levelOf(s, "flagBlue7")))) ||
    (j.redOnly !== undefined &&
      (!Object.is(j.redOnly, true) ||
        j.floor !== "bonus" ||
        j.step === "seven" ||
        s.at !== 1 ||
        s.hits !== 1 ||
        (j.step === "win" &&
          !(s.verdict?.won && s.verdict.session) &&
          !s.bonusNotice?.session))) ||
    s.hold ||
    s.rematch ||
    s.amount ||
    s.amountResult ||
    s.legend ||
    !s.phase ||
    !Object.keys(j).every((k) =>
      [
        "floor",
        "middle",
        "boost",
        "step",
        "kind",
        "setting",
        "redOnly",
        "skillSeven",
      ].includes(k),
    ) ||
    !isSetting(j.setting) ||
    ((s.upper || s.doubleNext) && j.floor !== "double")
  )
    return false;
  if (j.step === "seven") {
    const k = j.kind;
    return (
      (k === "bonus" || k === "double" || k === "blue") &&
      !(k === "bonus" && j.floor === "double") &&
      !s.spin &&
      !s.verdict &&
      !s.bonusNotice &&
      s.mode === "bonus" &&
      s.phase !== "intro" &&
      s.bonusType === k &&
      s.left === sevenAmount(k) &&
      sevenPositions(k).every((p, i) => s.positions[i] === p)
    );
  }
  if (j.kind !== undefined || s.mode !== "rush" || s.bonusType || !s.left)
    return false;
  return validJudgeStep(s, j.step, "judge");
}

function validJudgeStep(
  s: GameState,
  step: LiveJudge["step"],
  award: "judge" | "legend",
) {
  switch (step) {
    case "win":
      return s.verdict?.kind === award
        ? !s.spin && !s.bonusNotice
        : s.bonusNotice?.kind === award && !s.verdict;
    case "ready":
      return !s.spin && !s.verdict && !s.bonusNotice && !s.bet;
    default:
      return false;
  }
}
