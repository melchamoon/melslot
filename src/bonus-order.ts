import { remainingReels } from "./stop-order.ts";
import type { ParodyId } from "./engine/parody.ts";
import type { GameState, Seven, Spin } from "./engine/types.ts";
import { $ } from "./dom.ts";
import { asset } from "./files.ts";
import { playSample } from "./audio.ts";
import { rareNavigation } from "./play-lines.ts";
import dial from "./bonus-order.svg?raw";
import "./styles/bonus-order.css";

// Keep each paint server local to its reel, including in the single-file build.
// Each plate is mounted once and moved back here after its glint.
const order = $("bonusOrder");
const panel = $("panel");
const digits = order.querySelectorAll("span");
// Keep clear of the captions, NEXT and the payout throughout each film.
type Spot =
  "top-left" | "top-inset" | "top" | "upper-left" | "left" | "bottom-left";
const rareSpots: Record<ParodyId, Spot> = {
  notebook: "top-left",
  versus: "left",
  rpg: "top-left",
  downhill: "bottom-left",
  gekiga: "bottom-left",
  stick: "upper-left",
  cardduel: "top",
  golden: "top-left",
  nantoka: "bottom-left",
  stairs: "top-inset",
  sniper: "bottom-left",
  sentai: "upper-left",
  finale: "top-inset",
  shinken: "top",
  shop: "left",
};
const drawDial = (id: string) =>
  dial
    .trim()
    .replaceAll("dial-", "order-" + id + "-")
    .replace(/>\s+</g, "><");
digits.forEach((node, i) => {
  // The first stop asks for a seven. Its symbol covers the plate, and the
  // number moves to a small medal made of the same dial.
  node.innerHTML =
    "<b></b><div>" +
    drawDial(String(i)) +
    '<img alt="" /><em>' +
    drawDial(i + "-medal") +
    "</em></div>";
});
// tools/aim-symbols.ts makes these from the reel symbols. Keep the images
// themselves: once collected, the plate would load its picture again and
// appear without it.
function loadSeven(seven: Seven) {
  const image = new Image();
  image.src = asset("assets/aim-" + seven + ".webp");
  void image.decode().catch(() => {});
  return image;
}
const sevens = { red: loadSeven("red"), blue: loadSeven("blue") };

// The navigation group can be hidden on stop three while the last rim fades.
const trails = document.createElement("div");
trails.id = "orderTrails";
trails.setAttribute("aria-hidden", "true");
order.after(trails);
function clearOrderMotion() {
  delete order.dataset.motion;
  clearStopLights();
}
document.addEventListener("visibilitychange", clearOrderMotion);
panel.addEventListener("toggle", clearOrderMotion);

// Keep the real SVG (including its local paint servers) in only one place.
// The retiring plate is decorative: navigation and speech update immediately.
let paintedSpin: Spin | null = null;
let pendingOrderEntrance: Spin | null = null;
const retiring = new Set<() => void>();

export function queueOrderEntrance(spin: Spin | null) {
  pendingOrderEntrance = spin;
}

function clearStopLights() {
  for (const finish of retiring) finish();
}

function releasePlate(digit: HTMLElement, index: number) {
  const face = digit.querySelector("div");
  if (digit.hidden || !face || !digit.dataset.nav) return;
  const flash = document.createElement("span");
  flash.dataset.value = digit.dataset.nav;
  if (digit.dataset.seven) flash.dataset.seven = digit.dataset.seven;
  flash.classList.toggle("lit", digit.classList.contains("next"));
  flash.style.gridColumn = String(index + 1);
  flash.append(face);
  for (let j = 0; j < 6; j++) flash.append(document.createElement("i"));
  const finish = () => {
    if (!retiring.delete(finish)) return;
    digit.append(face);
    flash.remove();
  };
  retiring.add(finish);
  const onEnd = (event: AnimationEvent) => {
    // The ::after glint also targets this span, but ends before the rim.
    if (
      event.target === flash &&
      !event.pseudoElement &&
      event.animationName === "ring-release"
    )
      finish();
  };
  flash.addEventListener("animationend", onEnd);
  flash.addEventListener("animationcancel", onEnd);
  trails.append(flash);
}

function paintStopLights(
  s: GameState,
  blocked: boolean,
  previous: Spin | null,
) {
  if (!previous && !retiring.size) return;
  if (
    blocked ||
    s.amount ||
    s.amountResult ||
    s.bonusResult ||
    s.resultNotice ||
    s.verdict ||
    (s.spin && s.spin !== previous) ||
    document.hidden ||
    panel.open ||
    order.closest("[data-calm]")
  ) {
    clearStopLights();
    return;
  }
  // The engine clears s.spin on the last stop, but the accepted stop
  // remains in the original spin until this paint.
  if (previous?.nav)
    for (const index of previous.stopped) releasePlate(digits[index], index);
}

// The buttons and LCD share one stop order. Keep the original numbers even
// when the player stops a reel out of order or reloads between stops.
export function paintStops(
  s: GameState,
  stops: HTMLButtonElement[],
  /** An effect owns the screen, so not even the order shows. */
  blocked: boolean,
  /** The order shows from the lever, but the reels have yet to turn. */
  waiting: boolean,
) {
  const spin = blocked ? null : s.spin;
  const nav = spin?.nav;
  const surprise = !!spin && rareNavigation(s);
  // The lever knows the scene before its canvas or sound has loaded.
  const spot = surprise && s.parody ? rareSpots[s.parody.id] : undefined;
  const remaining = nav && spin ? remainingReels(spin, nav) : [];
  const next = remaining[0];
  // After a wrong first stop there is nothing left to aim at.
  const seven = nav && !spin.stopped.length ? spin.answer?.seven : undefined;
  // All inputs go through stop(). Its third press is still on the old
  // spin, while a save restored mid-spin always has a new object.
  const previous = paintedSpin;
  paintedSpin = s.spin;
  const fresh = !!s.spin && s.spin !== previous;
  const landed = fresh ? undefined : previous?.stopped.at(-1);
  const still = fresh || document.hidden || panel.open;
  paintStopLights(s, blocked, previous?.nav ? previous : null);
  order.hidden = next === undefined && !surprise;
  order.toggleAttribute("data-rare", surprise);
  if (spot) order.dataset.parodyNav = spot;
  else delete order.dataset.parodyNav;
  const animate =
    !order.hidden &&
    !document.hidden &&
    !panel.open &&
    !order.closest("[data-calm]");
  if (!animate || fresh) delete order.dataset.motion;
  else if (landed !== undefined && !stops[landed].disabled)
    order.dataset.motion = "handoff";

  // Only the accepted lever can queue an entrance. Wait for the screen to be
  // free, then consume it even if motion is disabled on that frame.
  if (pendingOrderEntrance !== s.spin || !blocked) {
    if (spin && pendingOrderEntrance === spin && !spin.stopped.length) {
      if (animate) order.dataset.motion = "enter";
      if (surprise && !document.hidden && !panel.open) playSample("rareNav");
    }
    pendingOrderEntrance = null;
  }
  if (surprise) {
    order.setAttribute("aria-label", "びっくりナビ、レア小役成立");
  } else if (remaining.length) {
    order.setAttribute(
      "aria-label",
      "停止順 " +
        remaining
          .map(
            (i) =>
              ["左", "中", "右"][i] +
              (seven && i === next
                ? "（" + (seven === "red" ? "赤7" : "青7") + "を狙う）"
                : ""),
          )
          .join("、"),
    );
  } else order.removeAttribute("aria-label");

  stops.forEach((button, i) => {
    // Check before disabling. A redraw, lock or repeated tap is not a stop.
    if (still) button.classList.remove("stop-hit");
    else if (i === landed && !button.disabled) {
      button.classList.add("stop-hit");
      const release = () => button.classList.remove("stop-hit");
      button.onanimationend = release;
      button.onanimationcancel = release;
    }
    const free = !!spin && !spin.stopped.includes(i);
    button.disabled = !free || waiting;
    const action = ["左", "中", "右"][i] + "リール停止";
    if (button.getAttribute("aria-label") !== action)
      button.setAttribute("aria-label", action);
    const number = free && nav ? String(nav.indexOf(i) + 1) : "";
    if (number) button.dataset.nav = number;
    else delete button.dataset.nav;
    button.classList.toggle("next", next === i);

    const digit = digits[i];
    // A single alert belongs to the whole spin, not to the first reel.
    const value = surprise && (spot ? i === 0 : free) ? "!" : number;
    digit.hidden = order.hidden || !value;
    digit.classList.toggle("next", !digit.hidden && next === i);
    if (seven && next === i) {
      digit.dataset.seven = seven;
      const image = digit.querySelector("img");
      const { src } = sevens[seven];
      if (image && image.src !== src) image.src = src;
    } else delete digit.dataset.seven;
    if (digit.hidden) delete digit.dataset.nav;
    else digit.dataset.nav = value;
    const text = digit.hidden ? "" : value;
    const label = digit.querySelector("b")!;
    if (label.textContent !== text) label.textContent = text;
  });
}
