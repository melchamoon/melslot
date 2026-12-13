import { $ } from "./dom.ts";
import type { GameState } from "./engine/types.ts";

type Balance = Pick<GameState, "coins" | "pay" | "games">;
const duration = 500;
const number = new Intl.NumberFormat();
const wallet = $("coins");
const payout = $("pay");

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
  if (settled && pay > 0 && !document.hidden) {
    active = { source: state, coins, pay, games, start: performance.now() };
    tick();
  } else paint(coins, pay);
}
