import { $ } from "./dom.ts";
import { stampCapacity } from "./engine/stamp.ts";
import type { GameState } from "./engine/types.ts";
import { playingResult } from "./verdict-still.ts";
import "./styles/stamp-ticket.css";

const card = $("stamp");
let awaiting: GameState["verdict"] = null;
let previous:
  | {
      game: GameState;
      games: number;
      spinning: boolean;
      count: number;
      issued: boolean;
    }
  | undefined;

function clearTicket() {
  if (!previous) return;
  previous = undefined;
  card.replaceChildren();
  delete card.dataset.issued;
}

function printTicket(count: number, issued: boolean) {
  card.toggleAttribute("data-issued", issued);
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
  if (issued) {
    const hint = document.createElement("small");
    hint.textContent = `リプレイ${stampCapacity}回で追加抽選`;
    card.append(hint);
  }
  return holes;
}

// Both gestures are one-shot. Restoring a saved card never replays either.
function issueTicket() {
  card.animate(
    [
      { transform: "translate(6%, -5%) rotate(-3deg)", opacity: 0 },
      { transform: "translate(0, 0) rotate(0)", opacity: 1 },
    ],
    { duration: 240, delay: 75, fill: "backwards", easing: "ease-out" },
  );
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

export function showTicket(view: GameState, s: GameState, aligning: boolean) {
  const result = playingResult(s);
  const justRevealed = result && result === awaiting;
  awaiting = s.verdict;
  const issued =
    !!result && !result.won && result.kind === "song" && !!result.stamp;
  // A fast following lever must not carry the arrival into the normal HUD.
  if (previous?.issued && !issued)
    for (const arrival of card.getAnimations()) arrival.cancel();
  if (
    aligning ||
    view.mode !== "normal" ||
    view.cue ||
    (!issued && (s.verdict || result))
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
  previous = { game: s, games: s.games, spinning: !!s.spin, count, issued };
  if (old?.count === count && old.issued === issued) return;
  const holes = printTicket(count, issued);
  if (card.closest("[data-calm]")) return;
  if (issued && justRevealed) issueTicket();
  if (earned && count === old.count + 1) press(holes.children[count - 1]);
}
