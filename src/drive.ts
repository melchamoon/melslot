import { $, element } from "./dom.ts";
import { blueCounter, travelMs } from "./blue-collect.ts";
import type { GameState } from "./engine/types.ts";
import { driveFrame, type DriveFrame } from "./drive-frame.ts";
import { clearDriveFlash, showDriveStage } from "./drive-stage.ts";
import { driveScore, prepareDriveNumerals } from "./drive-score.ts";
import { aimSkyNumber, sizeSkyNumber } from "./sky-number.ts";

const total = element("#driveTotal");
const totalDigits = element("span", total);
const cabinet = element("main");
const panel = $("panel");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const driveIntroMs = 330;
let score: HTMLElement | undefined;
let phase: DriveFrame["phase"] | undefined;
let extended = false;

const skySizes = new ResizeObserver((entries) => {
  for (const { target, borderBoxSize } of entries) {
    const width = borderBoxSize[0].inlineSize;
    if (width > 0 && target instanceof HTMLElement)
      sizeSkyNumber(target, width);
  }
});

const counter = blueCounter(({ total: value, gain, phase: step }) => {
  total.hidden = phase !== "drive" || value == null;
  if (!total.hidden && value != null) {
    const digits = String(value);
    total.style.setProperty("--drive-digits", String(digits.length));
    if (totalDigits.textContent !== digits)
      totalDigits.dataset.digit = totalDigits.textContent = digits;
  }
  if (step === "flight" && score) {
    const amount = element(".drive-amount", score).getBoundingClientRect();
    const number = element(".drive-figure", score);
    aimSkyNumber(number, totalDigits, amount);
    score.dataset.skyAward = step;
    score.setAttribute("data-motion", "");
    return;
  }
  if (step === "reveal" && score?.dataset.skyAward === "intro") {
    score.dataset.skyAward = step;
    return;
  }
  skySizes.disconnect();
  const animateResult = phase === "finish" && score?.dataset.phase === "drive";
  score?.remove();
  const amount = phase === "finish" ? value : gain;
  score =
    phase && amount != null
      ? driveScore(
          amount,
          phase,
          extended,
          animateResult ? motionAllowed : undefined,
        )
      : undefined;
  if (!score) return;
  total.after(score);
  if (phase === "drive") score.style.setProperty("--travel", travelMs + "ms");
  if (step === "intro") {
    const number = element(".drive-figure", score);
    sizeSkyNumber(number, Math.max(1, number.offsetWidth));
    skySizes.observe(number, { box: "border-box" });
    score.style.setProperty("--sky-intro", driveIntroMs + "ms");
    score.dataset.skyAward = step;
    score.setAttribute("data-motion", "");
  }
}, driveIntroMs);

function motionAllowed() {
  return (
    !reduced.matches &&
    !document.hidden &&
    !panel.open &&
    !cabinet.hasAttribute("data-calm")
  );
}

function settleMotion() {
  if (motionAllowed()) return;
  clearDriveFlash();
  if (!score) return;
  if (score.dataset.skyAward === "flight") counter.settle();
  else score.removeAttribute("data-motion");
  if (phase === "finish") {
    for (const animation of score.getAnimations({ subtree: true }))
      animation.cancel();
  }
}
reduced.addEventListener("change", settleMotion);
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
  if (phase === "drive") prepareDriveNumerals();

  settleMotion();
  const { legend: ledger, spin } = s;
  const gains = ledger?.gains;
  const gain = frame?.gain;
  const value = frame?.total;
  const stops = spin?.stopped.length ?? 0;
  const sameDrive =
    priorPhase === "drive" && phase === "drive" && previous?.ledger === ledger;
  const moving = motionAllowed();
  if (previous?.spin !== spin) clearDriveFlash();
  const flash =
    moving &&
    sameDrive &&
    previous &&
    previous.spin === spin &&
    stops === previous.stops + 1 &&
    (stops === 1 || stops === 2)
      ? stops
      : undefined;
  const shownGain = spin ? (stops ? spin.value : 0) : gain;
  showDriveStage(phase, shownGain ?? 0, spin ? stops : 3, flash, moving);
  const lever = sameDrive && !previous?.spin && !!spin;
  const stopped = sameDrive && !!previous?.spin && !spin;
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

  extended = !!frame?.extended;
  score?.removeAttribute("data-sky-award");
  if (phase === "drive" && gain && value != null) {
    counter.showSky(value, gain, stopped && moving);
  } else {
    const visibleTotal =
      phase === "drive" || phase === "finish" ? value : undefined;
    counter.show(visibleTotal, gain || undefined, false);
  }
}
