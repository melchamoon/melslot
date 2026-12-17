import { driveGames } from "./engine/legend.ts";
import { awardGames } from "./award-games.ts";
import { $, element } from "./dom.ts";
import { blueCounter, skyIntroMs, travelMs } from "./blue-collect.ts";
import type { GameState } from "./engine/types.ts";
import { driveFrame, type DriveCut, type DriveFrame } from "./drive-frame.ts";
import {
  clearDriveCut,
  setDriveMotion,
  showDriveStage,
} from "./drive-stage.ts";
import { driveScore, prepareDriveNumerals } from "./drive-score.ts";
import { aimSkyNumber } from "./sky-number.ts";

const showGames = awardGames($("stage"), true);
const total = element("#driveTotal");
const totalDigits = element("[data-digit]", total);
const cabinet = element("main");
const panel = $("panel");
let score:
  | {
      node: HTMLElement;
      phase: DriveFrame["phase"];
      skyAward?: "intro" | "reveal" | "flight";
    }
  | undefined;
let phase: DriveFrame["phase"] | undefined;

const counter = blueCounter(({ total: value, gain, phase: step }) => {
  total.hidden = phase !== "drive" || value == null;
  if (!total.hidden && value != null) {
    const digits = String(value);
    if (totalDigits.textContent !== digits)
      totalDigits.dataset.digit = totalDigits.textContent = digits;
  }
  if (step === "flight" && score) {
    const number = element(".drive-figure", score.node);
    aimSkyNumber(number, phase === "payout" ? $("count") : totalDigits);
    score.skyAward = score.node.dataset.skyAward = step;
    score.node.setAttribute("data-motion", "");
    return;
  }
  if (step === "reveal" && score?.skyAward === "intro") {
    score.skyAward = score.node.dataset.skyAward = step;
    return;
  }
  const animateResult = phase === "finish" && score?.phase === "drive";
  score?.node.remove();
  const amount = phase === "finish" ? value : gain;
  score = undefined;
  if (!phase || amount == null) return;
  const node = driveScore(amount, phase);
  score = { node, phase };
  total.after(node);
  if (phase !== "finish") node.style.setProperty("--travel", travelMs + "ms");
  node.style.setProperty("--sky-intro", skyIntroMs + "ms");
  if (step === "intro") score.skyAward = node.dataset.skyAward = step;
  if (step === "intro" || (animateResult && motionAllowed()))
    node.setAttribute("data-motion", "");
});

function motionAllowed() {
  return !document.hidden && !panel.open && !cabinet.hasAttribute("data-calm");
}

function settleMotion() {
  const moving = motionAllowed();
  setDriveMotion(moving);
  if (moving) return;
  clearDriveCut();
  if (!score) return;
  if (score.skyAward === "flight") counter.settle();
  else score.node.removeAttribute("data-motion");
  if (phase === "finish") {
    for (const animation of score.node.getAnimations({ subtree: true }))
      animation.cancel();
  }
}
document.addEventListener("visibilitychange", settleMotion);
panel.addEventListener("toggle", settleMotion);

let previous:
  | {
      ledger: GameState["legend"];
      spin: GameState["spin"];
      gains: number | undefined;
      gain: number | undefined;
      total: number | undefined;
    }
  | undefined;

export function showDrive(s: GameState, cut?: DriveCut) {
  const frame = driveFrame(s);
  const priorPhase = phase;
  phase = frame?.phase;
  if (!phase && !priorPhase) return;
  if (phase) cabinet.dataset.drive = phase;
  else delete cabinet.dataset.drive;
  if (phase) prepareDriveNumerals();

  if (!motionAllowed()) settleMotion();
  const { legend: ledger, spin } = s;
  const gains = ledger?.gains;
  const gain = frame?.gain;
  const value = frame?.total;
  const stops = spin?.stopped.length ?? 0;
  const samePlay =
    phase !== undefined &&
    phase !== "finish" &&
    priorPhase === phase &&
    previous?.ledger === ledger;
  const moving = motionAllowed();
  if (previous?.spin !== spin) clearDriveCut();
  const shownGain = spin ? (stops ? spin.value : 0) : gain;
  const cutColor =
    moving && phase === "drive" && samePlay && previous?.spin === spin
      ? cut?.color
      : undefined;
  showDriveStage(
    phase,
    shownGain ?? 0,
    spin ? stops : 3,
    cutColor,
    moving,
    gains === driveGames,
  );
  const lever = samePlay && !previous?.spin && !!spin;
  const stopped = samePlay && !!previous?.spin && !spin;
  const left = s.left - (spin?.value != null ? 1 : 0);
  showGames(phase === "drive" && left >= 0 ? left : undefined, lever && moving);
  const unchanged =
    priorPhase === phase &&
    previous?.ledger === ledger &&
    previous?.spin === spin &&
    previous?.gains === gains &&
    previous?.gain === gain &&
    previous?.total === value;
  previous = { ledger, spin, gains, gain, total: value };
  if (unchanged) return;
  if (lever && counter.advanceSky(moving)) return;

  if (score) {
    score.skyAward = undefined;
    delete score.node.dataset.skyAward;
  }
  if (phase !== "finish" && gain && value != null) {
    counter.showSky(value, gain, stopped && moving);
  } else {
    counter.show(value);
  }
}
