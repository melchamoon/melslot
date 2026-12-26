import {
  giftCount,
  giftInterval,
  livePointLimit,
} from "./engine/live-points.ts";
import { giftTone, previewStLamps } from "./engine/gifts.ts";
import { chest } from "./gift-chest.ts";
import { beat, playAdditionSound } from "./audio.ts";
import { gainResultSound } from "./engine/sound-cues.ts";
import { gainIntroSeconds } from "./sample-bank.ts";
import { pointMeter } from "./point-gain.ts";
import {
  afterglow,
  moves,
  runGauge,
  showGauge,
  stopGauge,
} from "./gauge/gauge.ts";
import { planSweep } from "./gauge/sweep.ts";
import "./styles/gauge.css";
import "./styles/gift-chest.css";
import { $, element } from "./dom.ts";
import type { GameState, SceneHold, Spin } from "./engine/types.ts";
import { rewardStep } from "./reward-steps.ts";
import "./styles/point-gain.css";
import { revealGifts, paintStLamps, openingDuration } from "./gift-reveal.ts";
const presents = $("gifts");
const meter = $("points");
const label = element("b", meter);
const digits = document.createElement("span");
const limit = document.createElement("small");
limit.textContent = limit.dataset.ink = "/" + giftInterval;
const centerHold = gainIntroSeconds * 1000;
const centerFlight = 220;
const pointHold = 300;
const pointFlight = 200;
/** No label flies on the last payout, so the ring starts after a short pause. */
const quietStart = 200;

type Stage = GameState["accel"];
/** The speed on the glass, and the game whose music the ring follows. */
let stage: Stage = 0;
let game: GameState | undefined;
type FinalGifts = { scene: SceneHold; points: number };
let gain:
  | {
      state: GameState;
      node?: HTMLElement;
      reveal?: ReturnType<typeof revealGifts>;
      pending: number;
      timer: number;
      nodeTimer?: number;
      /** What the ring still shows, until the award arrives. */
      held?: { points: number; stage: Stage };
      /** The points run in. Then the ring writes the digits itself. */
      running?: boolean;
      arrivalTimer?: number;
      closing?: FinalGifts;
    }
  | undefined;

export function finalGifts(s: GameState) {
  if (
    gain?.state === s &&
    s.bonusResult &&
    !s.resultBet &&
    !document.hidden &&
    !$("panel").open
  )
    return gain.closing;
  return undefined;
}

export function bonusStLamps(s: GameState) {
  // On the last payout the engine has already applied all the rewards.
  const before = gain?.closing?.scene.readout;
  const base = before
    ? { ...s, stLamps: before.stLamps, doubleNext: before.doubleNext }
    : s;
  return previewStLamps(base, gain?.pending ?? 0);
}

function clearGain() {
  if (!gain) return;
  clearTimeout(gain.timer);
  clearTimeout(gain.nodeTimer);
  clearTimeout(gain.arrivalTimer);
  gain.node?.remove();
  gain.reveal?.remove();
  stopGauge();
  gain = undefined;
}

// Only a fresh third stop can start a reveal. Never reconstruct one from the saved history.
export function showPointGain(
  s: GameState,
  before: SceneHold,
  spin: Spin,
  onFinish: () => void,
) {
  clearGain();
  if (s.parody || spin.stocked) return;
  const step = rewardStep(s, before, spin);
  if (document.hidden || !step || !before.readout || !spin.points) return;
  const { gifts, pulse } = step;
  const from = before.readout.points;
  const max = spin.role === "middleCherry";
  // A MAX prize settled on the last payout is separate from this roll.
  const value = max ? step.value : Math.min(step.value, spin.points.gain);
  const center = max || value >= 30;
  if (s.bonusResult && !gifts.length && !center) return;
  const closing = s.bonusResult
    ? { scene: { ...before }, points: max ? livePointLimit : from + value }
    : undefined;
  const node =
    closing && !center ? undefined : gainLabel(s, spin, value, pulse, center);
  const flying = center || !!node?.hasAttribute("data-flight");
  const arrival = center
    ? centerHold + centerFlight
    : flying
      ? pointHold + pointFlight
      : quietStart;
  // A direct fill runs in one turn, because it delivers no chests.
  const sweep =
    moves() && (flying || closing)
      ? planSweep(from, max ? giftInterval - (from % giftInterval) : value)
      : undefined;
  const launches = gifts.map((_, i) =>
    sweep ? arrival + sweep.turns[i] : flying ? arrival + 20 : 470,
  );
  const reveal = gifts.length
    ? revealGifts(
        gifts,
        launches,
        previewStLamps(
          {
            ...s,
            stLamps: before.readout.stLamps,
            doubleNext: before.readout.doubleNext,
          },
          gifts.length,
        ),
        () => {
          if (!gain) return;
          gain.pending = 0;
          paintStLamps(bonusStLamps(s));
        },
      )
    : undefined;
  if (!node && !reveal) return;
  const start = performance.now() + arrival;
  gain = {
    state: s,
    node,
    closing,
    reveal,
    pending: gifts.length,
    nodeTimer:
      node && reveal && !flying
        ? window.setTimeout(() => node.remove(), 1000)
        : undefined,
    timer: window.setTimeout(
      () => {
        // A page that has stopped painting never saw the ring come to rest.
        const cut = gain?.running;
        clearGain();
        if (cut || reveal || closing) onFinish();
      },
      reveal
        ? launches[launches.length - 1] + openingDuration
        : sweep
          ? arrival + sweep.span + afterglow
          : center
            ? arrival + 320
            : 1000,
    ),
  };
  if (center) {
    const sound = gainResultSound(max ? livePointLimit : value);
    if (sound) playAdditionSound(sound);
  }
  if (!flying && !sweep) return;
  const old = stage;
  gain.held = { points: from, stage: old };
  gain.arrivalTimer = window.setTimeout(() => {
    if (!gain) return;
    if (flying) node?.remove();
    // Refresh just the meter so the auto-play timer keeps its cadence.
    const points = closing?.points ?? s.points;
    if (!sweep) {
      gain.held = undefined;
      return settle(points, s.accel);
    }
    gain.running = true;
    announce(points);
    // More speed shows as the award strikes, less only after it has run in.
    if (s.accel > old) showStage(from, s.accel);
    const full = points >= livePointLimit;
    let passed = 0;
    runGauge({
      sweep,
      start,
      from,
      full,
      force: center ? 1 : 0.5,
      step(at, turns, running) {
        if (!gain?.running) return;
        const refill = turns > passed;
        passed = turns;
        if (refill) bump();
        if (!running) {
          gain.running = false;
          gain.held = undefined;
          return settle(points, s.accel, refill);
        }
        write(String(Math.floor(at)));
        showChest(giftCount(from) + turns, refill);
      },
    });
    bump();
  }, arrival);
}
function gainLabel(
  s: GameState,
  spin: Spin,
  value: number,
  pulse: string,
  center: boolean,
) {
  const max = spin.role === "middleCherry";
  const node = document.createElement("output");
  node.id = "pointGain";
  node.textContent = max ? "MAX" : "+" + value;
  node.setAttribute(
    "aria-label",
    max ? "ライブポイント満タン" : "ライブポイント " + value + "ポイント獲得",
  );
  node.toggleAttribute("data-order", !!spin.nav);
  node.dataset.pulse = pulse;
  if (center) {
    node.setAttribute("data-center", "");
    node.toggleAttribute("data-max", max);
    node.style.setProperty("--center-hold", centerHold + "ms");
    node.style.setProperty("--center-flight", centerFlight + "ms");
    meter.after(node);
    return node;
  }
  // Only travel to a point total the player can actually see.
  if (
    !s.bonusNotice &&
    !s.verdict &&
    !s.resultNotice &&
    !s.judge &&
    !s.amount &&
    !s.amountResult &&
    s.mode === "bonus" &&
    !meter.closest("[data-calm]")
  ) {
    node.setAttribute("data-flight", "");
    node.style.setProperty("--point-hold", pointHold + "ms");
    node.style.setProperty("--point-flight-duration", pointFlight + "ms");
  }
  meter.after(node);
  return node;
}
/** The digits jump as an award or a full turn strikes the ring. */
function bump() {
  label.animate([{ scale: 1.16 }, { scale: 1 }], {
    duration: 320,
    easing: "cubic-bezier(0.2, 0.7, 0.3, 1)",
  });
}
function write(text: string) {
  meter.classList.toggle("full", text === "MAX");
  if (text === "MAX") {
    if (label.textContent !== text) label.textContent = text;
    return;
  }
  if (digits.textContent !== text)
    digits.textContent = digits.dataset.ink = text;
  if (!digits.isConnected) label.replaceChildren(digits, limit);
}
function announce(points: number) {
  const { value, spoken } = pointMeter(points);
  if (meter.getAttribute("aria-valuetext") === spoken) return;
  meter.setAttribute("aria-valuemax", String(giftInterval));
  meter.setAttribute("aria-valuenow", String(value));
  meter.setAttribute("aria-valuetext", spoken);
}
/** The chest that the ring fills next. A new one pops up after each turn. */
function showChest(opened: number, refill = false) {
  const tone = giftTone(opened + 1);
  if (!refill && presents.dataset.tone === tone) return;
  presents.dataset.tone = tone;
  presents.toggleAttribute("data-refill", refill);
  presents.innerHTML = chest(tone);
}
function showStage(points: number, next: Stage) {
  stage = next;
  meter.dataset.speed = String(next);
  showGauge({ points, stage }, () => (game ? beat(game).phase : 0));
}
function settle(points: number, next: Stage, refill = false) {
  const { value, full } = pointMeter(points);
  announce(points);
  write(full ? "MAX" : String(value));
  showStage(points, next);
  if (full) presents.hidden = true;
  if (!presents.hidden) showChest(giftCount(points), refill);
}
export function showGifts(
  s: GameState,
  {
    points,
    hidden,
    bonus,
    collecting,
  }: { points: number; hidden: boolean; bonus: boolean; collecting: boolean },
) {
  game = s;
  if (
    gain &&
    (s !== gain.state ||
      s.spin ||
      $("panel").open ||
      document.hidden ||
      !collecting)
  )
    clearGain();
  meter.hidden = hidden;
  if (gain?.running) {
    if (moves()) return;
    stopGauge();
    gain.running = false;
    gain.held = undefined;
  }
  const held = gain?.held;
  presents.hidden = !collecting;
  settle(held?.points ?? points, held?.stage ?? (bonus ? s.accel : 0));
}
