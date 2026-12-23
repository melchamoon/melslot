import { playSessionGold } from "./session-gold.ts";
import { queueAwardFilm, clearAwardFilm } from "./award-film.ts";
import { bonusCaption } from "./bonus-caption.ts";
import { element } from "./dom.ts";
import { initial } from "./engine/game.ts";
import type { GameState, Verdict } from "./engine/types.ts";
import { asset } from "./files.ts";
import { clearLightGuide, playLightGuide } from "./light-guide.ts";
import { guideClock, guideTone } from "./guide-timing.ts";
import { sessionLanding, type Reveal } from "./reveal-timing.ts";
import { premieres } from "./premiere.ts";
import { playSessionEntry } from "./session-entry.ts";
import { playStoryWin, settleStoryWin } from "./st-story-view.ts";
import { symbolSource } from "./symbols.ts";
import { playingResult, useVerdictStill } from "./verdict-still.ts";
import "./styles/award-view.css";
import "./styles/bonus-notice.css";
import "./styles/award-lights.css";
import "./styles/session-entry.css";
import success from "./session-success.svg?raw";
import "./styles/session-success.css";

type Win = Extract<Verdict, { won: true }>;
const isSessionEntry = (win: Win) =>
  win.kind === "cz" || win.kind === "high" || win.kind === "extra";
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

function awardCard({ kind, clip, session }: Win): Card {
  if (session || kind === "upper") {
    const prefix =
      session?.kind === "high" ? "high" : session?.kind === "cz" ? "cz" : "wa";
    return {
      ...notice("セッション成功"),
      art: "assets/" + prefix + "-win",
      detail:
        kind === "upper"
          ? "上位ライブRUSH確定"
          : kind === "legend" && prefix === "wa"
            ? "DUAL DRIVE"
            : "ボーナス確定",
    };
  }
  switch (kind) {
    case "cz":
      return {
        art: "assets/cz-entry",
        title: "セッションチャレンジ",
        detail: "セッション成功でボーナス！？",
        color: "aqua",
      };
    case "high":
      return {
        art: "assets/high-entry",
        title: "超セッションチャレンジ",
        detail: "セッション成功でボーナス！？",
        color: "rose",
      };
    case "extra":
      return {
        art: "assets/wa-entry",
        title: "和楽器セッション",
        detail: "セッション成功で上位ライブRUSH！？",
        color: "gold",
      };
    case "opening":
      return notice(bonusCaption(kind));
    case "legend":
      return notice("");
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
// The thin confirmation frame stays a sibling of the text, never inside it.
const trim = document.createElement("i");
trim.className = "notice-trim";
trim.setAttribute("aria-hidden", "true");
award.append(band, trim);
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
let previewing = false;
let stopSessionEntry: (() => void) | undefined;
const seal = document.createElement("template");
seal.innerHTML = success;
const stars = seal.content.firstElementChild!;
function prepare(win: Win) {
  const src = asset(awardCard(win).art + ".jpg");
  if (prepared?.getAttribute("src") === src) return;
  prepared = new Image();
  prepared.alt = "";
  prepared.src = src;
}
function dress(win: Win, card: Card, confirmed: boolean) {
  award.toggleAttribute("data-confirmed", confirmed || win.kind === "upper");
  award.toggleAttribute(
    "data-session-win",
    !!win.session || win.kind === "upper",
  );
  award.dataset.kind = win.kind;
  award.dataset.tone = card.color;
  award.dataset.awardClip = win.clip;
}
// The card waits under the light guide and fades in with the plate's own
// fade-out, so the old stage never shows between them. Its picture, shade
// and frame are already final; the main spin only adds text and lights.
let primed: { win: Win; image: HTMLImageElement } | undefined;
let backing: HTMLImageElement | undefined;
function dropBacking() {
  backing?.remove();
  backing = undefined;
  if (!primed) return;
  const { image } = primed;
  primed = undefined;
  award.removeAttribute("data-primed");
  award.style.removeProperty("--guide-duration");
  award.style.animationDelay = "";
  if (presented) return;
  award.hidden = true;
  if (image.parentNode === award) image.remove();
}
function holdBacking(s: GameState, win: Win, onset: number) {
  const plate = lcd.querySelector<HTMLElement>(":scope > .light-guide");
  if (!plate || !prepared || presented) return;
  const duration = plate.style.getPropertyValue("--guide-duration");
  const delay = -Math.max(0, performance.now() - onset) + "ms";
  // A late picture keeps the stage still under the card's later sweep.
  if (prepared.complete && prepared.naturalWidth) {
    const image = prepared;
    image.removeAttribute("data-entry-fade");
    primed = { win, image };
    dress(win, awardCard(win), !!s.bonusNotice);
    delete award.dataset.restored;
    award.style.setProperty("--outgoing", 'url("' + image.src + '")');
    award.style.setProperty("--guide-duration", duration);
    award.style.animationDelay = delay;
    award.setAttribute("data-primed", "");
    award.prepend(image);
    award.hidden = false;
    return;
  }
  // A session card whose image missed the handoff fades in once it loads.
  // Keep the outgoing stage instead of starting a second guide handoff.
  if (isSessionEntry(win)) return;
  backing = new Image();
  backing.alt = "";
  backing.className = "award-backing";
  backing.setAttribute("aria-hidden", "true");
  backing.src = prepared.src;
  backing.style.setProperty("--guide-duration", duration);
  backing.style.animationDelay = delay;
  lcd.insertBefore(backing, award);
}
function removeCard() {
  presented = undefined;
  dropBacking();
  clearAwardFilm();
  lights.remove();
  award.querySelector(".session-gold")?.remove();
  stars.remove();
  delete award.dataset.sessionWin;
  stopSessionEntry?.();
  stopSessionEntry = undefined;
  band.append(detail, title);
  delete award.dataset.confirmed;
  delete award.dataset.restored;
  settleStoryWin();
  award.hidden = true;
  presented = undefined;
  prepared = undefined;
  for (const image of award.querySelectorAll(":scope > img")) image.remove();
}

// Fetched only once the card with its confirmed words is on screen, so no
// request or delay can precede the announcement. It dissolves over the usual
// picture. Without it, or on a quick lever, that picture simply stays.
function showPremiere(win: Win, id: GameState["premiere"]) {
  if (!id) return;
  const image = new Image();
  image.alt = "";
  image.className = "award-premiere";
  image.dataset.premiere = id;
  image.src = asset(premieres[id].art + ".jpg");
  void image.decode().then(
    () => {
      if (win === presented) band.before(image);
    },
    () => {},
  );
}

export function cancelAwardView(next?: Verdict) {
  // An accepted lever can use the same image already loading behind the
  // question. Recreating it here races the start of the light guide.
  const keep =
    next?.won &&
    prepared?.getAttribute("src") === asset(awardCard(next).art + ".jpg")
      ? prepared
      : undefined;
  clearLightGuide();
  removeCard();
  if (keep) {
    keep.onload = keep.onerror = null;
    prepared = keep;
  }
}

export function lightAward(s: GameState, cue: Reveal, onset: number) {
  if (!s.spin) return;
  const win = cue === "chance" ? undefined : s.spin.verdict;
  if (cue !== "chance" && !win?.won) return;
  if (win?.won) prepare(win);
  dropBacking();
  playLightGuide({
    tone: guideTone[cue],
    onset,
    // The lever already played the reverse or jackpot sample.
    silent: true,
  });
  if (win?.won) holdBacking(s, win, onset);
}

// This turn's artwork stays above the stage while the reels are live and
// after settlement, even if a different verdict is already pending.
export function showAward(s: GameState, active: boolean, fresh = false) {
  if (previewing) return;
  const win = playingResult(s);
  if (!active || !win?.won) {
    if (active) dropBacking();
    if (presented) removeCard();
    if (s.verdict?.won) prepare(s.verdict);
    return;
  }
  presentAward(s, win, fresh);
}

function presentAward(s: GameState, win: Win, fresh: boolean) {
  const spin = s.spin;
  if (win === presented) {
    if (document.querySelector("dialog[open]")) clearAwardFilm();
    return;
  }
  const kept = primed?.win === win ? primed.image : undefined;
  const handoff = !!kept || !!(backing?.complete && backing.naturalWidth);
  if (kept) presented = win;
  else if (!award.hidden) removeCard();
  if (lcd.querySelector(".light-guide")) clearLightGuide();
  presented = win;
  if (!kept) prepare(win);
  const card = awardCard(win);
  const image = kept ?? prepared!;
  if (kept) dropBacking();
  dress(win, card, !!s.bonusNotice);
  award.toggleAttribute("data-restored", !fresh);
  useVerdictStill(award, win);
  // After the light guide the new still is already on screen. The card's
  // sweep must not uncover the stage from before the lever again.
  if (handoff)
    award.style.setProperty("--outgoing", 'url("' + image.src + '")');
  detail.textContent = card.detail;
  detail.dataset.headline = card.detail;
  title.textContent = card.title;
  const sessionEntry = isSessionEntry(win);
  if (sessionEntry) {
    detail.textContent = " " + card.detail;
    band.append(title, detail);
  }
  if (sessionEntry) title.dataset.text = card.title;
  else delete title.dataset.text;
  if (win.session || win.kind === "upper") award.insertBefore(stars, trim);
  showSevens(card.seven);
  const reveal = () => {
    if (win !== presented) return;
    if (image.naturalWidth && image.parentNode !== award) {
      if (sessionEntry && fresh && !handoff)
        image.setAttribute("data-entry-fade", "");
      else image.removeAttribute("data-entry-fade");
      award.prepend(image);
    }
    dropBacking();
  };
  if (image.complete) reveal();
  else image.onload = image.onerror = reveal;
  if (sessionEntry)
    stopSessionEntry = playSessionEntry(
      award,
      band,
      fresh,
      handoff,
      () => win === presented,
    );
  else if (!win.session && win.kind !== "upper")
    award.insertBefore(lights, band);
  if (fresh && win.session && !award.closest("main[data-calm]"))
    playSessionGold(award);
  award.hidden = false;
  showPremiere(win, s.premiere);
  if (fresh && s.bonusNotice && win.story) playStoryWin();
  if (
    fresh &&
    spin &&
    !spin.stopped.length &&
    !sessionEntry &&
    !win.session &&
    win.kind !== "judge" &&
    win.clip !== "legend" &&
    win.kind !== "upper"
  )
    queueAwardFilm(award, win.clip);
}

// Preview the same handoff and card as play, without reserving a draw or
// modifying the cabinet's state. Cleanup lets the actual card restore.
export function previewSessionAward(
  kind: "cz" | "high" | "extra",
  landing: () => void,
  done: () => void,
) {
  cancelAwardView();
  previewing = true;
  const s = initial();
  const win: Win = { won: true, kind, clip: "session" };
  prepare(win);
  const image = prepared!;
  const onset = performance.now();
  playLightGuide({ tone: guideTone.session, onset, silent: true });
  const prime = () => {
    if (previewing && prepared === image) holdBacking(s, win, onset);
  };
  if (image.complete) prime();
  else image.onload = prime;
  award.style.pointerEvents = "auto";
  award.onclick = done;
  const clock = guideClock(onset, sessionLanding, {
    flowers: landing,
    glassOff: clearLightGuide,
    release() {},
    play: () => {
      presentAward(s, win, true);
      award.style.zIndex = "12";
    },
  });
  return () => {
    clock.cancel();
    previewing = false;
    award.style.removeProperty("pointer-events");
    award.style.removeProperty("z-index");
    award.onclick = null;
    cancelAwardView();
  };
}
