import { overture } from "./concert-opening.ts";
import { element } from "./dom.ts";
import type { GameState, Spin } from "./engine/types.ts";
import "./styles/wagakki-win.css";
import "./styles/encore-start.css";
import "./styles/st-entry.css";

const lcd = element(".lcd");
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
let active: { layer: HTMLElement; game: Spin } | undefined;
let expires: ReturnType<typeof setTimeout> | undefined;

function dismiss() {
  clearTimeout(expires);
  active?.layer.remove();
  active = undefined;
}
reduce.addEventListener("change", dismiss);

// Only a new, accepted lever starts a cut. A restored save can show the
// complete title without reconstructing the shutters or firing a sample.
export function syncLiveEntry(s: GameState, paused: boolean) {
  if (active && (paused || active.game !== s.spin)) dismiss();
}
function mount(root: HTMLElement, layer: HTMLElement, game: Spin, ms: number) {
  dismiss();
  active = { layer, game };
  root.append(layer);
  expires = setTimeout(dismiss, ms);
}

// Fold the last view of the instruments aside to reveal the high five.
// The flecks pass above or below the two faces. No draw RNG is consumed.
export function wagakkiWin(award: HTMLElement, s: GameState) {
  if (
    !s.spin ||
    reduce.matches ||
    document.hidden ||
    s.moviesMode !== "all" ||
    award.closest("[data-calm]")
  )
    return;
  const layer = document.createElement("aside");
  layer.className = "wagakki-fanfare";
  layer.setAttribute("aria-hidden", "true");
  layer.append(document.createElement("i"), document.createElement("i"));
  const spark = document.createElement("em");
  layer.append(spark);
  for (let i = 0; i < 16; i++) {
    const chip = document.createElement("i");
    const direction = i % 2 ? 1 : -1;
    const spread = Math.floor(i / 2);
    const x = direction * (6 + spread * 5.8 + (i % 3));
    const y = spread > 5 ? 10 + (i % 4) * 4.1 : -12 - (i % 5) * 2.5;
    chip.style.setProperty("--x", x + "cqw");
    chip.style.setProperty("--y", y + "cqw");
    chip.style.setProperty("--turn", direction * (110 + i * 23) + "deg");
    chip.style.animationDelay = 390 + (i % 5) * 42 + "ms";
    spark.append(chip);
  }
  mount(award, layer, s.spin, 1740);
}

// An entry can share the return clip, but never a result or a lock.
// Restrict both the visual and its lifetime to this actual spin.
export function liveStart(s: GameState) {
  if (
    !s.spin ||
    s.spin.verdict ||
    s.moviesMode === "off" ||
    document.hidden ||
    lcd.querySelector("#lock:not([hidden]), #bonusOrder:not([hidden])")
  )
    return;
  const card = document.createElement("div");
  card.id = "encoreStart";
  card.setAttribute("role", "status");
  card.dataset.tier = s.upper ? "upper" : "regular";
  card.dataset.phase = s.phase;
  card.toggleAttribute(
    "data-still",
    reduce.matches || s.moviesMode === "major" || !!lcd.closest("[data-calm]"),
  );
  if (!card.hasAttribute("data-still")) card.append(overture(s, lcd));
  const title = document.createElement("strong");
  if (s.upper) title.append("上位");
  if (s.phase === "st") {
    const call = document.createElement("span");
    call.textContent = "開演";
    title.append("アンコール", call, "！");
  } else title.append("ライブRUSH！");
  card.append(title);
  mount(lcd, card, s.spin, 1580);
}
