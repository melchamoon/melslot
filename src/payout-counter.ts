import { $, element } from "./dom.ts";
import { letterMark } from "./letter-marks.ts";
import { roles } from "./engine/rules.ts";
import "./styles/payout-counter.css";
import type { GameState } from "./engine/types.ts";

type Balance = Pick<GameState, "coins" | "pay" | "games">;
const duration = 500;
const number = new Intl.NumberFormat();
const wallet = $("coins");
const payout = $("pay");
const meter = element(".meter");
const cabinet = element("main");
element(".coin", meter).replaceChildren(letterMark("M"));
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const capacity = Math.max(...Object.values(roles).map(([, pay]) => pay));

// A single strip below the payout label. Count only medals already visible
// on the two readouts, including skipped frames. No separate motion clock.
let rail: HTMLElement | undefined;

function quiet() {
  return (
    reduced.matches ||
    cabinet.matches("[inert], [data-calm]") ||
    $("panel").open
  );
}
function clearTrail() {
  if (!rail) return;
  rail.remove();
  rail = undefined;
  meter.removeAttribute("data-deposit");
}
reduced.addEventListener("change", clearTrail);

function beginTrail() {
  if (quiet()) return;
  const strip = document.createElement("i");
  strip.className = "payout-rail";
  strip.setAttribute("aria-hidden", "true");
  strip.style.setProperty("--slots", String(capacity));
  strip.onanimationend = strip.onanimationcancel = (event) => {
    if (rail === strip && event.target === strip) clearTrail();
  };
  payout.parentElement!.append(strip);
  rail = strip;
}

function light(paid: number, total: number) {
  if (!rail || !paid) return;
  if (quiet()) return clearTrail();
  while (rail.childElementCount < paid)
    rail.append(document.createElement("i"));
  if (paid === total) meter.setAttribute("data-deposit", "");
}

function paint(coins: number, pay: number) {
  const amount = number.format(coins);
  if (wallet.textContent !== amount) {
    wallet.textContent = amount;
    wallet.style.setProperty("--characters", String(amount.length));
  }
  const paid = number.format(pay);
  if (payout.textContent !== paid) payout.textContent = paid;
}

// Only the two readouts count up. Settlement, saving and the next wager
// always see the full balance, even when the animation is interrupted.
let active:
  (Balance & { source: Balance; start: number; timer?: number }) | undefined;
function tick() {
  if (!active) return;
  const { coins, pay, start } = active;
  const elapsed = performance.now() - start;
  const paid = Math.min(pay, Math.floor((elapsed * pay) / duration));
  paint(coins - pay + paid, paid);
  light(paid, pay);
  if (paid === pay) {
    active = undefined;
    return;
  }
  // At most one callback per medal. A missed frame skips to the amount
  // already due instead of extending the count or building a timer queue.
  const due = start + ((paid + 1) * duration) / pay;
  active.timer = window.setTimeout(tick, Math.ceil(due - performance.now()));
}

export function showMedals(state: Balance, settled = false) {
  const { coins, pay, games } = state;
  if (rail && quiet()) clearTrail();
  if (active) {
    if (
      !settled &&
      !document.hidden &&
      active.source === state &&
      active.coins === coins &&
      active.pay === pay &&
      active.games === games
    )
      return;
    clearTimeout(active.timer);
    active = undefined;
  }
  clearTrail();
  if (settled && pay > 0 && !document.hidden) {
    active = { source: state, coins, pay, games, start: performance.now() };
    beginTrail();
    tick();
  } else paint(coins, pay);
}
