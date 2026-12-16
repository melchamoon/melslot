import { $, element } from "./dom.ts";
import { blueCounter, travelMs } from "./blue-collect.ts";
import type { GameState } from "./engine/types.ts";
import { driveFrame, type DriveFrame } from "./drive-frame.ts";
import { showDriveStage } from "./drive-stage.ts";
import {
  driveFigure,
  driveScore,
  prepareDriveNumerals,
} from "./drive-score.ts";

const total = element("#driveTotal");
const totalDigits = element("span", total);
const cabinet = element("main");
const panel = $("panel");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let score: HTMLElement | undefined;
let displayedTotal: number | undefined;
let phase: DriveFrame["phase"] | undefined;
let extended = false;

function flyToTotal() {
  const amount = score?.querySelector(".drive-amount");
  if (!amount) return;
  const from = amount.getBoundingClientRect();
  const to = totalDigits.getBoundingClientRect();
  const x = to.x + to.width / 2 - from.x - from.width / 2;
  const y = to.y + to.height / 2 - from.y - from.height / 2;
  score?.setAttribute("data-collecting", "");
  amount.animate(
    [
      { transform: "none" },
      { transform: `translate(${x}px, ${y}px) scale(.2)`, opacity: 0 },
    ],
    { duration: travelMs, easing: "ease-in-out", fill: "forwards" },
  );
}

const counter = blueCounter(({ total: value, gain, phase: step }) => {
  total.hidden = phase !== "drive" || value == null;
  if (phase === "drive" && value != null && value !== displayedTotal) {
    displayedTotal = value;
    const digits = String(value);
    total.style.setProperty("--drive-digits", String(digits.length));
    totalDigits.replaceChildren(driveFigure(digits));
  }
  if (step === "flight") {
    flyToTotal();
    return;
  }
  score?.remove();
  const amount = phase === "finish" ? value : gain;
  score =
    phase && amount != null ? driveScore(amount, phase, extended) : undefined;
  if (score) total.after(score);
});

function motionAllowed() {
  return (
    !reduced.matches &&
    !document.hidden &&
    !panel.open &&
    !cabinet.hasAttribute("data-calm")
  );
}

function settleFlight() {
  if (score?.hasAttribute("data-collecting") && !motionAllowed())
    counter.settle();
}
reduced.addEventListener("change", settleFlight);
document.addEventListener("visibilitychange", settleFlight);
panel.addEventListener("toggle", settleFlight);

let previous:
  | {
      ledger: GameState["legend"];
      spin: GameState["spin"];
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
  showDriveStage(phase);
  if (phase === "drive") prepareDriveNumerals();

  settleFlight();
  const { legend: ledger, spin } = s;
  const gains = ledger?.gains;
  const gain = frame?.gain;
  const value = frame?.total;
  const sameDrive =
    priorPhase === "drive" && phase === "drive" && previous?.ledger === ledger;
  const lever = sameDrive && !previous?.spin && !!spin;
  const unchanged =
    priorPhase === phase &&
    previous?.ledger === ledger &&
    previous?.spin === spin &&
    previous?.gains === gains &&
    previous?.gain === gain &&
    previous?.total === value;
  previous = { ledger, spin, gains, gain, total: value };
  if (unchanged) return;
  if (lever && counter.advanceSky(motionAllowed())) return;

  extended = !!frame?.extended;
  if (phase === "drive" && gain && value != null) {
    counter.showSky(value, gain, false);
  } else {
    const visibleTotal =
      phase === "drive" || phase === "finish" ? value : undefined;
    counter.show(visibleTotal, gain || undefined, false);
  }
}
