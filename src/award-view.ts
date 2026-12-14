import { queueAwardFilm, clearAwardFilm } from "./award-film.ts";
import { rushTitle, wagakkiWin } from "./live-entry.ts";
import { bonusCaption } from "./bonus-caption.ts";
import { element } from "./dom.ts";
import type { GameState, Verdict } from "./engine/types.ts";
import { asset } from "./files.ts";
import { clearLightGuide, playLightGuide } from "./light-guide.ts";
import { guideTone } from "./guide-timing.ts";
import type { Reveal } from "./reveal-timing.ts";
import { symbolSource } from "./symbols.ts";
import { playingResult, useVerdictStill } from "./verdict-still.ts";
import "./styles/award-view.css";
import "./styles/bonus-notice.css";
import "./styles/award-lights.css";
import "./bonus-order.ts";

type Win = Extract<Verdict, { won: true }>;
interface Card {
  art: string;
  title: string;
  detail: string;
  color: "gold" | "aqua" | "rose" | "blue" | "red";
  seven?: "red" | "double" | "blue";
}

function notice(
  title: string,
  color: Card["color"] = "gold",
  seven?: Card["seven"],
): Card {
  return {
    art: "assets/bonus-celebrate",
    detail: "ボーナス確定",
    title,
    color,
    seven,
  };
}

function awardCard({ kind, clip }: Win): Card {
  switch (kind) {
    case "cz":
      return {
        art: "assets/selection",
        title: "セッション",
        detail: "突入！",
        color: "aqua",
      };
    case "high":
      return {
        art: "assets/encore",
        title: "超セッション",
        detail: "突入！",
        color: "rose",
      };
    case "extra":
      return {
        art: "assets/wagakki-entry",
        title: "和楽器セッション",
        detail: "突入！",
        color: "gold",
      };
    case "upper":
      return {
        art: "assets/wagakki-win",
        title: "ライブRUSH",
        detail: "和楽器セッション 成功",
        color: "gold",
      };
    case "opening":
      return notice(bonusCaption(kind));
    case "legend":
    case "judge":
      return notice("");
    case "bonus":
      return notice(bonusCaption(kind), "red", "red");
    case "double":
      return notice(bonusCaption(kind, clip), "red", "double");
    case "blue":
      return notice(
        bonusCaption(kind, clip),
        clip === "premium" ? "gold" : "blue",
        "blue",
      );
    default:
      throw new Error("Unknown award");
  }
}

const lcd = element(".lcd");
const award = document.createElement("div");
award.id = "awardArt";
award.hidden = true;
award.setAttribute("role", "status");
const band = document.createElement("div");
const detail = document.createElement("span");
const title = document.createElement("b");
band.append(detail, title);
award.append(band);
lcd.append(award);

// Keep the two outer lighting rigs apart from the text and the real
// video. Its arrival and departure must never recreate either portrait.
function awardLights() {
  const wings = document.createElement("section");
  wings.className = "award-lights";
  wings.setAttribute("aria-hidden", "true");
  for (const edge of ["left", "right"]) {
    const side = document.createElement("div");
    side.className = "award-wing " + edge;
    for (const item of ["crown", "thread", "flecks"]) {
      const accent = document.createElement("div");
      accent.className = "award-" + item;
      side.append(accent);
    }
    wings.append(side);
  }
  return wings;
}
const lights = awardLights();

function showSevens(seven: Card["seven"]) {
  if (!seven) return;
  const row = document.createElement("i");
  row.setAttribute("aria-hidden", "true");
  for (let i = 0; i < (seven === "double" ? 2 : 1); i++) {
    const icon = new Image();
    icon.alt = "";
    icon.src = symbolSource(seven === "blue" ? 3 : 0);
    row.append(icon);
  }
  title.prepend(row);
}

// Preload behind the suspense layer, without revealing either the award
// text or its artwork. A slow or failed image keeps the live stage visible.
let prepared: HTMLImageElement | undefined;
let presented: Win | undefined;
function prepare(win: Win) {
  const src = asset(awardCard(win).art + ".jpg");
  if (prepared?.getAttribute("src") === src) return;
  prepared = new Image();
  prepared.alt = "";
  prepared.src = src;
}
// The still waits under the light guide and fades in with the plate's
// own fade-out, so the old stage never shows between them. It is dropped
// once the card itself, or anything else, owns the screen.
let backing: HTMLImageElement | undefined;
function dropBacking() {
  backing?.remove();
  backing = undefined;
}
function holdBacking(onset: number) {
  const plate = lcd.querySelector<HTMLElement>(":scope > .light-guide");
  if (!plate || !prepared) return;
  backing = new Image();
  backing.alt = "";
  backing.className = "award-backing";
  backing.setAttribute("aria-hidden", "true");
  backing.src = prepared.src;
  backing.style.setProperty(
    "--guide-duration",
    plate.style.getPropertyValue("--guide-duration"),
  );
  backing.style.animationDelay = -Math.max(0, performance.now() - onset) + "ms";
  lcd.insertBefore(backing, award);
}
function removeCard() {
  dropBacking();
  clearAwardFilm();
  lights.remove();
  delete award.dataset.confirmed;
  delete award.dataset.restored;
  award.hidden = true;
  presented = undefined;
  prepared = undefined;
  award.querySelector(":scope > img")?.remove();
}

export function cancelAwardView() {
  clearLightGuide();
  removeCard();
}

export function lightAward(s: GameState, cue: Reveal, onset: number) {
  if (s.moviesMode === "off" || !s.spin) return;
  if (cue !== "chance") {
    const win = s.spin.verdict;
    if (!win?.won) return;
    prepare(win);
  }
  dropBacking();
  playLightGuide({
    light: s.moviesMode === "major",
    tone: guideTone[cue],
    onset,
    // The lever already played the reverse or jackpot sample.
    silent: true,
  });
  if (cue !== "chance") holdBacking(onset);
}

// This turn's artwork stays above the stage while the reels are live and
// after settlement, even if a different verdict is already pending.
export function showAward(s: GameState, active: boolean, fresh = false) {
  const spin = s.spin;
  const win = playingResult(s);
  if (!active || !win?.won) {
    if (active) dropBacking();
    if (presented) removeCard();
    if (s.verdict?.won) prepare(s.verdict);
    return;
  }
  if (win === presented) {
    if (s.moviesMode !== "all" || document.querySelector("dialog[open]"))
      clearAwardFilm();
    return;
  }
  const handoff = backing?.complete && !!backing.naturalWidth;
  if (!award.hidden) removeCard();
  if (lcd.querySelector(".light-guide")) clearLightGuide();
  presented = win;
  prepare(win);
  const card = awardCard(win);
  const image = prepared!;
  award.toggleAttribute("data-confirmed", !!s.bonusNotice);
  award.toggleAttribute("data-restored", !fresh);
  useVerdictStill(award, win);
  // After the light guide the new still is already on screen. The card's
  // sweep must not uncover the stage from before the lever again.
  if (handoff)
    award.style.setProperty("--outgoing", 'url("' + image.src + '")');
  award.dataset.kind = win.kind;
  award.dataset.tone = card.color;
  award.dataset.awardClip = win.clip;
  detail.textContent = card.detail;
  detail.dataset.headline = card.detail;
  title.textContent = card.title;
  if (win.kind === "upper") rushTitle(title);
  showSevens(card.seven);
  const reveal = () => {
    if (win === presented && image.naturalWidth) award.prepend(image);
    dropBacking();
  };
  if (image.complete) reveal();
  else image.onload = image.onerror = reveal;
  if (win.kind !== "upper") award.insertBefore(lights, band);
  award.hidden = false;
  if (fresh && win.kind === "upper") wagakkiWin(award, s);
  if (
    fresh &&
    spin &&
    !spin.stopped.length &&
    s.moviesMode === "all" &&
    win.kind !== "judge" &&
    win.clip !== "legend" &&
    win.kind !== "upper"
  )
    queueAwardFilm(award, win.kind === "extra" ? "wagakki" : win.clip);
}
