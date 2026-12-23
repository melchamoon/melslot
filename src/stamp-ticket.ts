import { $, element } from "./dom.ts";
import { playSample, stopSample } from "./audio.ts";
import { stampCapacity } from "./engine/stamp.ts";
import type { GameState } from "./engine/types.ts";
import { playingResult } from "./verdict-still.ts";
import "./styles/stamp-ticket.css";

const card = $("stamp");
const screen = element(".lcd");
let previous:
  | {
      game: GameState;
      games: number;
      spinning: boolean;
      count: number;
    }
  | undefined;
// A new card from a failed song waits for the normal screen to come back.
let held = false;
let arrival: { notice: HTMLElement; motion: Animation } | undefined;

function clearTicket() {
  if (!previous) return;
  previous = undefined;
  releaseTicket();
  card.replaceChildren();
}

function printTicket(count: number) {
  const stub = document.createElement("div");
  stub.className = "stamp-stub";
  stub.setAttribute("role", "meter");
  stub.setAttribute("aria-label", "スタンプカード");
  stub.setAttribute("aria-valuemin", "0");
  stub.toggleAttribute("data-full", count === stampCapacity);
  stub.setAttribute("aria-valuemax", String(stampCapacity));
  stub.setAttribute("aria-valuenow", String(count));
  stub.setAttribute(
    "aria-valuetext",
    `${count}個（${stampCapacity}個で追加抽選）`,
  );
  const holes = document.createElement("span");
  holes.setAttribute("aria-hidden", "true");
  for (let i = 0; i < stampCapacity; i++) {
    const mark = document.createElement("i");
    mark.toggleAttribute("data-ink", i < count);
    holes.append(mark);
  }
  const tally = document.createElement("b");
  tally.textContent = count + "/" + stampCapacity;
  stub.append(holes, tally);
  card.replaceChildren(stub);
  return holes;
}

// Hide the settled card through the lever's dissolve. Only the lever after
// the failure calls this; nothing is saved, so a reload never replays it.
export function holdTicket() {
  releaseTicket();
  held = true;
  card.toggleAttribute("data-pending", true);
}
// Any interruption shows the settled card in its usual place at once.
export function releaseTicket() {
  if (!held && !arrival) return;
  held = false;
  card.removeAttribute("data-pending");
  card.removeAttribute("data-arriving");
  // A card filed early never lands, so its strike must not follow.
  if (arrival && Number(arrival.motion.currentTime) < landing * 1000)
    stopSample("stampCard");
  arrival?.notice.remove();
  arrival?.motion.cancel();
  arrival = undefined;
}

// Lands the card large under the portraits, then files it in its usual
// place. Measure that place instead of assuming the HUD layout.
const travel = { duration: 1630, delay: 400 };
const lands = 305;
const landing = (travel.delay + lands) / 1000;
const settle = "cubic-bezier(0.33, 1, 0.68, 1)";
const tuck = "cubic-bezier(0.33, 0, 0.67, 1)";
export function presentTicket() {
  if (!held) return;
  if (!card.firstChild || document.hidden || card.closest("[data-calm]"))
    return releaseTicket();
  held = false;
  const notice = document.createElement("div");
  notice.className = "stamp-award";
  notice.setAttribute("role", "status");
  const title = document.createElement("b");
  title.textContent = "スタンプカード獲得！";
  const hint = document.createElement("small");
  hint.textContent = `リプレイ${stampCapacity}回でチャンス！？`;
  notice.append(title, hint);
  screen.append(notice);
  card.toggleAttribute("data-arriving", true);
  card.removeAttribute("data-pending");
  const motion = card.animate(arrive(), { ...travel, fill: "both" });
  arrival = { notice, motion };
  playSample("stampCard", landing);
  motion.onfinish = () => {
    if (arrival?.motion === motion) releaseTicket();
  };
}
function arrive(): Keyframe[] {
  // Without motion, the card simply appears in place in the same order.
  if (matchMedia("(prefers-reduced-motion: reduce)").matches)
    return [
      { offset: 0, opacity: 0 },
      { offset: lands / travel.duration, opacity: 1 },
      { offset: 1, opacity: 1 },
    ];
  const lcd = screen.getBoundingClientRect();
  const box = card.getBoundingClientRect();
  const unit = lcd.width / 100;
  const x = lcd.left + lcd.width / 2 - (box.left + box.width / 2);
  const y = lcd.top + 33 * unit - (box.top + box.height / 2);
  const at = (dy: number, turn: number, scale: number) =>
    `translate(${x}px, ${y + dy * unit}px) rotate(${turn}deg) scale(${scale})`;
  return [
    { offset: 0, opacity: 0, transform: at(4, -8, 1.14), easing: settle },
    {
      offset: lands / travel.duration,
      opacity: 1,
      transform: at(0, 0, 1.66),
    },
    {
      offset: 1120 / travel.duration,
      opacity: 1,
      transform: at(0, 0, 1.66),
      easing: tuck,
    },
    { offset: 1, opacity: 1, transform: "translate(0, 0) rotate(0) scale(1)" },
  ];
}

function press(mark: Element) {
  mark.animate(
    [
      { transform: "rotate(-30deg) scale(1.85)", opacity: 0.22 },
      { transform: "rotate(-8deg) scale(0.85)", offset: 0.46 },
      { transform: "rotate(0) scale(1)" },
    ],
    { duration: 270, easing: "ease-out" },
  );
}

// The card stays off a result screen, including the common song failure
// that issued it. The following lever announces it once.
export function showTicket(view: GameState, s: GameState, aligning: boolean) {
  if (
    aligning ||
    view.mode !== "normal" ||
    view.cue ||
    s.verdict ||
    playingResult(s)
  )
    return clearTicket();

  // Only observe the displayed count. Never consult the lever's pending
  // stamp or the hidden result of the extra draw. A new save has no history.
  const old = previous?.game === s ? previous : undefined;
  const stopped = !!old && old.spinning && !s.spin && s.games === old.games + 1;
  const earned = stopped && s.replay;
  let count = view.stamps;
  // The engine spends the card when it fills. Keep its last mark
  // for the settled screen only, without recreating a usable card.
  if (
    count == null &&
    !s.spin &&
    s.replay &&
    old &&
    ((earned && old.count === stampCapacity - 1) ||
      (old.count === stampCapacity && s.games === old.games))
  )
    count = stampCapacity;
  if (count == null) return clearTicket();
  previous = { game: s, games: s.games, spinning: !!s.spin, count };
  if (old?.count === count) return;
  const holes = printTicket(count);
  if (card.closest("[data-calm]")) return;
  if (earned && count === old.count + 1) press(holes.children[count - 1]);
}
