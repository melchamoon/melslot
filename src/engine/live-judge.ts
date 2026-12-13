import { amounts, defaultSetting, isBonus } from "./rules.ts";
import { debugBuild } from "../build.ts";
import { beginRewards } from "./gifts.ts";
import { sevenPositions, symbolAt } from "./reels.ts";
import { validRight, blueRate, doubleRate } from "./judge-right.ts";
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
  s.hold = null;
  s.hits++;
  s.chain++;
  s.bonusType = "";
  s.resume = s.phase === "intro" ? 50 : s.phase === "st" ? 10 : s.left - 1;
}

function result(judge: LiveJudge, setting: Setting, roll: number): JudgeKind {
  const blue = judge.boost === 2 ? 0.75 : judge.boost ? 0.5 : blueRate(setting);
  if (roll < blue) return "blue";
  return judge.floor === "double" || roll < doubleRate(setting)
    ? "double"
    : "bonus";
}

function sevenAmount(kind: JudgeKind) {
  return kind === "blue" ? 0 : amounts[kind];
}

// Only the lever after all three JUDGE stops can enter here. This lever
// neither wagers nor spins; a replay from the preceding round survives it.
export function decideJudge(
  s: GameState,
  rng: Random = Math.random,
  force?: JudgeKind,
) {
  const judge = s.judge;
  if (!judge || judge.step !== "ready" || s.spin || s.bet) return false;
  const setting = judge.setting ?? s.setting;
  const odds = debugBuild ? setting : defaultSetting;
  const requested =
    debugBuild && (force === "bonus" || force === "double" || force === "blue")
      ? force
      : null;
  const kind =
    requested && !(requested === "bonus" && judge.floor === "double")
      ? requested
      : result(judge, odds, rng());
  judge.kind = kind;
  judge.step = "seven";
  s.mode = "bonus";
  if (s.phase === "intro") s.phase = "main";
  s.bonusType = kind;
  s.left = sevenAmount(kind);
  beginRewards(s);
  s.lastClip = kind;
  // The alternate gallery film has no effect on the paid blue bonus.
  const film = s.upper && kind === "blue" ? "premium" : kind;
  s.movies[film] = (s.movies[film] || 0) + 1;
  s.message = "";
  const row = s.history[0];
  if (row?.label === "ボーナス確定！")
    row.label = { bonus: "BIG BONUS", double: "W BONUS", blue: "BLUE BONUS" }[
      kind
    ];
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
  if (spin?.event === "judge" && !spin.forced) return false;
  if (
    (j || s.amount) &&
    spin &&
    (isBonus(spin.role) ||
      spin.attack ||
      spin.event ||
      spin.rush ||
      spin.points ||
      spin.session ||
      spin.cue ||
      !!spin.nav !==
        (s.amount?.kind === "blue" && spin.role === "bell" && !spin.common))
  )
    return false;
  if (!j)
    return (
      j === null &&
      !Object.values(s.meters).some((meter) => meter.judging) &&
      s.bonusNotice?.kind !== "judge" &&
      s.verdict?.kind !== "judge"
    );
  if (
    !validRight(j) ||
    s.hold ||
    s.amount ||
    s.amountResult ||
    s.attack ||
    s.legend ||
    !s.phase ||
    !Object.keys(j).every((k) =>
      ["floor", "middle", "boost", "step", "kind", "setting"].includes(k),
    ) ||
    (j.setting !== undefined && ![1, 2, 3, 4, 5, 6].includes(j.setting)) ||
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
  switch (j.step) {
    case "win":
      return s.verdict?.kind === "judge"
        ? !s.spin && !s.bonusNotice
        : s.bonusNotice?.kind === "judge" && !s.verdict;
    case "live":
      return !!s.spin && !s.verdict && !s.bonusNotice;
    case "ready":
      return !s.spin && !s.verdict && !s.bonusNotice && !s.bet;
    default:
      return false;
  }
}
