import { overture } from "./concert-opening.ts";
import { element } from "./dom.ts";
import type { GameState, Spin } from "./engine/types.ts";
import "./styles/wagakki-win.css";
import "./styles/encore-start.css";
import "./styles/st-entry.css";
import "./styles/gold-letters.css";
import "./styles/rush-entry.css";
import "./styles/wagakki-rush.css";

const lcd = element(".lcd");
// The moving ライブRUSH！ title stays longer than the other entry cards.
const titleHold = { long: 2200, short: 1580 } as const;
let active:
  { layer: HTMLElement; game: Spin; release?: () => void } | undefined;
let expires: ReturnType<typeof setTimeout> | undefined;

function dismiss() {
  clearTimeout(expires);
  const release = active?.release;
  active?.layer.remove();
  active = undefined;
  // update() can dismiss the card itself. Redraw after it returns.
  if (release) queueMicrotask(release);
}
// The reels wait for the entry card. Its removal, for any reason, starts them.
export const holdingReels = () => !!active?.release;

// Only a new, accepted lever starts a cut. A restored save can show the
// complete title without reconstructing the shutters or firing a sample.
export function syncLiveEntry(s: GameState, paused: boolean) {
  if (active && (paused || active.game !== s.spin)) dismiss();
}
function mount(
  root: HTMLElement,
  layer: HTMLElement,
  game: Spin,
  ms: number,
  release?: () => void,
) {
  dismiss();
  active = { layer, game, release };
  root.append(layer);
  expires = setTimeout(dismiss, ms);
}

// Fold the last view of the instruments aside to reveal the high five.
// The flecks pass above or below the two faces. No draw RNG is consumed.
export function wagakkiWin(award: HTMLElement, s: GameState) {
  if (!s.spin || document.hidden || award.closest("[data-calm]")) return;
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
  // RUSH lands at ~1150ms: the still whites out under the gold letters.
  const white = document.createElement("div");
  white.className = "wa-rush-white";
  layer.append(white);
  mount(award, layer, s.spin, 1740);
}

// The session win names the live in the same extruded gold as its opening.
// A halo of rays and sparks sits behind; the text stays "ライブRUSH".
export function rushTitle(title: HTMLElement) {
  const float = document.createElement("i");
  float.className = "wa-rush";
  const halo = document.createElement("i");
  halo.className = "wa-rush-halo";
  halo.setAttribute("aria-hidden", "true");
  for (const name of ["wa-rush-shade", "wa-rush-rays", "wa-rush-flash"]) {
    const layer = document.createElement("i");
    layer.className = name;
    halo.append(layer);
  }
  const sparks = document.createElement("i");
  sparks.className = "wa-rush-sparks";
  for (let i = 0; i < 20; i++) {
    const spark = document.createElement("i");
    const angle = (i / 20) * Math.PI * 2 + 0.3;
    const reach = 30 + ((i * 7) % 5) * 6;
    spark.style.setProperty("--x", Math.cos(angle) * reach + "cqw");
    spark.style.setProperty("--y", Math.sin(angle) * reach * 0.45 + "cqw");
    spark.style.animationDelay = 1110 + (i % 3) * 30 + "ms";
    sparks.append(spark);
  }
  halo.append(sparks);
  float.append(halo);
  for (const text of ["ライブ", "RUSH"]) {
    const words = document.createElement("i");
    words.className = "gold-letters";
    words.dataset.text = words.textContent = text;
    float.append(words);
  }
  title.replaceChildren(float);
}

// Rays, a flash and gold sparks behind the letters. A fixed pattern, so no
// draw RNG is consumed. Sparks fly wide from the impact of RUSH！.
function burst() {
  const back = document.createElement("i");
  back.className = "rush-burst";
  back.setAttribute("aria-hidden", "true");
  const sparks = document.createElement("i");
  sparks.className = "rush-sparks";
  for (let i = 0; i < 18; i++) {
    const spark = document.createElement("i");
    const angle = (i / 18) * Math.PI * 2 + 0.17;
    const reach = 44 + ((i * 7) % 5) * 6;
    spark.style.setProperty("--x", Math.cos(angle) * reach + "cqw");
    spark.style.setProperty("--y", Math.sin(angle) * reach * 0.5 + "cqw");
    spark.style.setProperty("--lead", 510 + (i % 4) * 25 + "ms");
    sparks.append(spark);
  }
  for (const name of ["rush-shade", "rush-rays", "rush-flash"]) {
    const layer = document.createElement("i");
    layer.className = name;
    back.append(layer);
  }
  back.append(sparks);
  return back;
}

// Speed lines and a white-out across the whole screen for the second slam.
function screenBurst() {
  const screen = document.createElement("i");
  screen.className = "rush-screen";
  screen.setAttribute("aria-hidden", "true");
  for (const name of ["rush-lines", "rush-white"]) {
    const layer = document.createElement("i");
    layer.className = name;
    screen.append(layer);
  }
  return screen;
}

// The stage behind jolts with the letters. Added on top of any camera move,
// it zooms in a little so the shaken edges never show the bare screen.
const jolt = [
  [0, 0, 1, 0],
  [-0.8, 0.6, 1.02, 0.06],
  [0.6, -0.4, 1.02, 0.12],
  [0, 0, 1.01, 0.37],
  [-3, 2, 1.07, 0.4],
  [2.6, -1.8, 1.07, 0.45],
  [-2, -1.2, 1.06, 0.5],
  [1.6, 1.2, 1.05, 0.56],
  [-1, 0.6, 1.04, 0.63],
  [0.6, -0.4, 1.03, 0.72],
  [-0.3, 0.2, 1.01, 0.84],
  [0, 0, 1, 1],
].map(([x, y, zoom, offset]) => ({
  transform: `translate(${x}cqw, ${y}cqw) scale(${zoom})`,
  offset,
}));

// An entry can share the return clip, but never a result or a bonus order.
// Restrict both the visual and its lifetime to this actual spin.
// Lever, then the card, then the reels: redraw holds them until it ends.
export function liveStart(s: GameState, redraw: () => void, upgrade: boolean) {
  if (
    !s.spin ||
    s.spin.verdict ||
    document.hidden ||
    lcd.querySelector("#bonusOrder:not([hidden])")
  )
    return;
  const card = document.createElement("div");
  card.id = "encoreStart";
  card.setAttribute("role", "status");
  card.dataset.tier = s.upper ? "upper" : "regular";
  card.dataset.phase = s.phase;
  card.toggleAttribute("data-still", !!lcd.closest("[data-calm]"));
  if (!card.hasAttribute("data-still")) card.append(overture(s, lcd));
  const title = document.createElement("strong");
  if (s.phase === "st") {
    const call = document.createElement("span");
    call.textContent = "開演";
    title.append("アンコール", call, "！");
  } else {
    const live = document.createElement("b");
    live.className = "gold-letters rush-live";
    live.dataset.text = live.textContent = "ライブ";
    const rush = document.createElement("b");
    rush.className = "gold-letters rush-name";
    rush.dataset.text = rush.textContent = "RUSH！";
    if (upgrade) {
      const row = document.createElement("span");
      row.className = "rush-upgrade-row";
      const prefix = document.createElement("b");
      prefix.className = "gold-letters rush-upgrade-letter";
      prefix.dataset.text = prefix.textContent = "超";
      row.append(prefix, live);
      title.append(row);
    } else {
      title.append(live);
    }
    title.append(rush);
    if (!card.hasAttribute("data-still")) {
      title.prepend(burst());
      card.append(screenBurst());
      if (upgrade) {
        const bolt = document.createElement("i");
        bolt.className = "rush-upgrade-bolt";
        bolt.setAttribute("aria-hidden", "true");
        card.append(bolt);
      }
      lcd
        .querySelector("#backdrop")
        ?.animate(jolt, { duration: 700, delay: 260, composite: "add" });
    }
  }
  card.append(title);
  // The moving gold title stays longer than the other cards.
  const long = s.phase !== "st" && !card.hasAttribute("data-still");
  const ms = long ? titleHold.long : titleHold.short;
  // The CSS animations read the same length, so the card fades as it leaves.
  card.style.setProperty("--title-ms", ms + "ms");
  mount(lcd, card, s.spin, ms, redraw);
  redraw();
}
