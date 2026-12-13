import {
  queueAwardFilm,
  clearAwardFilm,
  dismissAwardFilm,
} from "./award-film.ts";
import { playAwardSound } from "./audio.ts";
import { bonusCaption } from "./bonus-caption.ts";
import { element } from "./dom.ts";
import type { GameState, Verdict } from "./engine/types.ts";
import { asset } from "./files.ts";
import { clearLightGuide, playLightGuide } from "./light-guide.ts";
import { symbolSource } from "./symbols.ts";
import "./styles/award-view.css";
import "./styles/bonus-notice.css";
import "./styles/bonus-order.css";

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
        detail: "CZ 突入",
        color: "aqua",
      };
    case "high":
      return {
        art: "assets/encore",
        title: "超セッション",
        detail: "CZ 突入",
        color: "rose",
      };
    case "extra":
      return {
        art: "assets/wagakki-entry",
        title: "和楽器セッション",
        detail: "上位 CZ 突入",
        color: "gold",
      };
    case "upper":
      return {
        art: "assets/wagakki-win",
        title: "上位ライブRUSH",
        detail: "和楽器セッション 成功",
        color: "gold",
      };
    case "opening":
    case "legend":
      return notice(bonusCaption(kind));
    case "bonus":
      return notice(bonusCaption(kind), "red", "red");
    case "double":
      return notice(bonusCaption(kind), "red", "double");
    case "episode":
      return notice(bonusCaption(kind), "gold", "double");
    case "blue":
      return notice(
        bonusCaption(kind, clip),
        clip === "premium" ? "gold" : "blue",
        "blue",
      );
    case "premium":
      return notice(bonusCaption(kind), "gold", "red");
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
let fading: ReturnType<typeof setTimeout> | undefined;
function prepare(win: Win) {
  const src = asset(awardCard(win).art + ".jpg");
  if (prepared?.getAttribute("src") === src) return;
  prepared = new Image();
  prepared.alt = "";
  prepared.src = src;
}
function removeCard() {
  clearTimeout(fading);
  clearAwardFilm();
  delete award.dataset.leaving;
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

function dismissCard() {
  presented = undefined;
  if (
    award.closest("[data-calm]") ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    return removeCard();
  dismissAwardFilm();
  award.dataset.leaving = "";
  fading = setTimeout(removeCard, 125);
}

export function lightAward(s: GameState, short = false) {
  const win = s.spin?.verdict;
  if (!win?.won || win.kind === "upper") return;
  prepare(win);
  const session = win.clip === "session";
  if (short || s.moviesMode === "off") {
    playAwardSound(session ? "session" : "bonus");
    return;
  }
  playLightGuide({
    light: s.moviesMode === "major",
    shortFallback: true,
    session,
  });
}

// CZ cards belong to the first stop. The bonus card survives all three
// stops and BET. Only an accepted lever or a result clears its notice.
export function showAward(s: GameState, active: boolean) {
  const spin = s.spin;
  const win =
    s.bonusNotice ?? (!spin?.stopped.length ? spin?.verdict : undefined);
  if (!active || !win?.won) {
    if (presented) {
      if (spin?.stopped.length === 1) dismissCard();
      else removeCard();
    }
    if (s.verdict?.won) prepare(s.verdict);
    return;
  }
  if (win === presented) {
    if (s.moviesMode !== "all" || document.querySelector("dialog[open]"))
      clearAwardFilm();
    return;
  }
  if (!award.hidden) removeCard();
  if (lcd.querySelector(".light-guide")) clearLightGuide();
  presented = win;
  prepare(win);
  const card = awardCard(win);
  const image = prepared!;
  award.toggleAttribute("data-confirmed", !!s.bonusNotice);
  award.toggleAttribute(
    "data-restored",
    !!s.bonusNotice && (!spin || spin.stopped.length > 0),
  );
  award.dataset.kind = win.kind;
  award.dataset.tone = card.color;
  award.dataset.awardClip = win.clip;
  detail.textContent = card.detail;
  detail.dataset.headline = card.detail;
  title.textContent = card.title;
  showSevens(card.seven);
  const reveal = () => {
    if (win === presented && image.naturalWidth) award.prepend(image);
  };
  if (image.complete) reveal();
  else image.onload = reveal;
  award.hidden = false;
  if (
    spin &&
    !spin.stopped.length &&
    s.moviesMode === "all" &&
    win.kind !== "upper"
  )
    queueAwardFilm(award, win.kind === "extra" ? "wagakki" : win.clip);
}
