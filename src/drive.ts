import { awardGames } from "./award-games.ts";
import { $, element } from "./dom.ts";
import { blueCounter, skyIntroMs, travelMs } from "./blue-collect.ts";
import type { GameState } from "./engine/types.ts";
import { driveFrame, type DriveFrame } from "./drive-frame.ts";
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
let score: HTMLElement | undefined;
let phase: DriveFrame["phase"] | undefined;

const counter = blueCounter(({ total: value, gain, phase: step }) => {
  total.hidden = phase !== "drive" || value == null;
  if (!total.hidden && value != null) {
    const digits = String(value);
    if (totalDigits.textContent !== digits)
      totalDigits.dataset.digit = totalDigits.textContent = digits;
  }
  if (step === "flight" && score) {
    const number = element(".drive-figure", score);
    aimSkyNumber(number, phase === "payout" ? $("count") : totalDigits);
    score.dataset.skyAward = step;
    score.setAttribute("data-motion", "");
    return;
  }
  if (step === "reveal" && score?.dataset.skyAward === "intro") {
    score.dataset.skyAward = step;
    return;
  }
  const animateResult = phase === "finish" && score?.dataset.phase === "drive";
  score?.remove();
  const amount = phase === "finish" ? value : gain;
  score = phase && amount != null ? driveScore(amount, phase) : undefined;
  if (!score) return;
  total.after(score);
  if (phase !== "finish") score.style.setProperty("--travel", travelMs + "ms");
  score.style.setProperty("--sky-intro", skyIntroMs + "ms");
  if (step === "intro") score.dataset.skyAward = step;
  if (step === "intro" || (animateResult && motionAllowed()))
    score.setAttribute("data-motion", "");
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
  if (score.dataset.skyAward === "flight") counter.settle();
  else score.removeAttribute("data-motion");
  if (phase === "finish") {
    for (const animation of score.getAnimations({ subtree: true }))
      animation.cancel();
  }
}
document.addEventListener("visibilitychange", settleMotion);
panel.addEventListener("toggle", settleMotion);

let previous:
  | {
      ledger: GameState["legend"];
      spin: GameState["spin"];
      stops: number;
      gains: number | undefined;
      gain: number | undefined;
      total: number | undefined;
    }
  | undefined;

export function showDrive(s: GameState) {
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
  const firstStop =
    moving &&
    phase === "drive" &&
    samePlay &&
    stops === 1 &&
    previous?.stops === 0 &&
    previous.spin === spin;
  showDriveStage(
    phase,
    shownGain ?? 0,
    spin ? stops : 3,
    firstStop,
    moving,
    gains === 7,
  );
  const lever = samePlay && !previous?.spin && !!spin;
  const stopped = samePlay && !!previous?.spin && !spin;
  const left = s.left - (spin?.value != null ? 1 : 0);
  showGames(phase === "drive" && left > 0 ? left : undefined, lever && moving);
  const unchanged =
    priorPhase === phase &&
    previous?.ledger === ledger &&
    previous?.spin === spin &&
    previous?.gains === gains &&
    previous?.gain === gain &&
    previous?.total === value;
  previous = { ledger, spin, stops, gains, gain, total: value };
  if (unchanged) return;
  if (lever && counter.advanceSky(moving)) return;

  score?.removeAttribute("data-sky-award");
  if (phase !== "finish" && gain && value != null) {
    counter.showSky(value, gain, stopped && moving);
  } else {
    counter.show(value);
  }
}
