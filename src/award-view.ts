import { playSessionGold } from "./session-gold.ts";
import { queueAwardFilm, clearAwardFilm } from "./award-film.ts";
import { awardTitle, type Heading } from "./award-title.ts";
import { bonusCaption } from "./bonus-caption.ts";
import { element } from "./dom.ts";
import { initial } from "./engine/game.ts";
import type { GameState, Verdict } from "./engine/types.ts";
import { asset } from "./files.ts";
import { clearLightGuide, playLightGuide } from "./light-guide.ts";
import { guideClock, guideTone } from "./guide-timing.ts";
import { sessionLanding, type Reveal } from "./reveal-timing.ts";
import { premieres } from "./premiere.ts";
import { playStoryWin, settleStoryWin } from "./st-story-view.ts";
import { symbolSource } from "./symbols.ts";
import { calm } from "./title-card.ts";
import { playingResult, useVerdictStill } from "./verdict-still.ts";
import "./styles/award-view.css";
import "./styles/bonus-notice.css";
import success from "./session-success.svg?raw";
import "./styles/session-success.css";

type Win = Extract<Verdict, { won: true }>;
const isSessionEntry = (win: Win) =>
  win.kind === "cz" || win.kind === "high" || win.kind === "extra";
type Tone = "gold" | "aqua" | "rose" | "blue" | "red";
interface Card {
  art: string;
  tone: Tone;
  /** How the card looks up to the moment 超 breaks in. */
  usual?: Pick<Card, "art" | "tone">;
  heading: Heading;
  /** Names the bonus where its kind is known already. */
  plate?: string;
  seven?: "red" | "double" | "blue";
}

const sure: Heading = { title: "bonusFixed", lines: ["ボーナス", "確定"] };
const notice = (
  plate?: string,
  tone: Tone = "gold",
  seven?: Card["seven"],
): Card => ({
  art: "assets/bonus-celebrate",
  heading: sure,
  plate,
  tone,
  seven,
});
const challenge: Card = {
  art: "assets/cz-entry",
  tone: "aqua",
  heading: {
    title: "session",
    lines: ["セッション", "チャレンジ"],
    caption: "セッション成功でボーナス！？",
  },
};

function sessionWin(kind: Win["kind"], room: "cz" | "high" | "wa"): Card {
  const heading: Heading =
    kind === "upper"
      ? { title: "rushFixed", lines: ["上位ライブRUSH", "確定"] }
      : kind === "legend" && room === "wa"
        ? { title: "driveFixed", lines: ["DUAL ", "DRIVE"] }
        : sure;
  return {
    art: "assets/" + room + "-win",
    tone: "gold",
    heading: { ...heading, note: "セッション成功" },
  };
}

function awardCard({ kind, clip, session }: Win): Card {
  if (session || kind === "upper")
    return sessionWin(
      kind,
      session?.kind === "high" ? "high" : session?.kind === "cz" ? "cz" : "wa",
    );
  switch (kind) {
    case "cz":
      return challenge;
    case "high":
      return {
        art: "assets/high-entry",
        tone: "rose",
        usual: challenge,
        heading: {
          title: "superSession",
          lines: ["超", "セッション", "チャレンジ"],
          caption: "セッション成功でボーナス！？",
        },
      };
    case "extra":
      return {
        art: "assets/wa-entry",
        tone: "gold",
        heading: {
          title: "wagakki",
          lines: ["和楽器", "セッション"],
          caption: "セッション成功で上位ライブRUSH！？",
        },
      };
    case "opening":
      return notice(bonusCaption(kind));
    case "legend":
    case "judge":
      return notice();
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
// The thin frame of a sure win, in front of its picture.
const trim = document.createElement("i");
trim.className = "notice-trim";
trim.setAttribute("aria-hidden", "true");
award.append(trim);
lcd.append(award);

function plateOf({ plate, seven }: Card) {
  if (!plate) return undefined;
  const type = document.createElement("b");
  type.className = "award-plate";
  type.textContent = plate;
  if (seven) {
    const row = document.createElement("i");
    row.setAttribute("aria-hidden", "true");
    for (let i = 0; i < (seven === "double" ? 2 : 1); i++) {
      const icon = new Image();
      icon.alt = "";
      icon.src = symbolSource(seven === "blue" ? 3 : 0);
      row.append(icon);
    }
    type.prepend(row);
  }
  return type;
}

// Preload behind the suspense layer, without revealing either the award
// text or its artwork. A slow or failed image keeps the live stage visible.
// The pictures are in the order they appear.
let prepared: HTMLImageElement[] = [];
let presented: Win | undefined;
let previewing = false;
let title: ReturnType<typeof awardTitle> | undefined;
const seal = document.createElement("template");
seal.innerHTML = success;
const stars = seal.content.firstElementChild!;
function picture(src: string) {
  const image = new Image();
  image.alt = "";
  image.src = src;
  return image;
}
function picturesOf(win: Win) {
  const { usual, art } = awardCard(win);
  const names = usual ? [usual.art, art] : [art];
  return names.map((name) => asset(name + ".jpg"));
}
function isPrepared(win: Win) {
  const sources = prepared.map((image) => image.getAttribute("src"));
  return sources.join() === picturesOf(win).join();
}
function prepare(win: Win) {
  if (!isPrepared(win)) prepared = picturesOf(win).map(picture);
}
function dress(win: Win, tone: Tone, confirmed: boolean) {
  award.toggleAttribute("data-confirmed", confirmed || win.kind === "upper");
  award.toggleAttribute(
    "data-session-win",
    !!win.session || win.kind === "upper",
  );
  award.dataset.kind = win.kind;
  award.dataset.tone = tone;
  award.dataset.awardClip = win.clip;
}
// The card waits under the light guide and fades in with the plate's own
// fade-out, so the old stage never shows between them. Its picture and frame
// are already final; the main spin only adds the words.
let primed: { win: Win; pictures: HTMLImageElement[] } | undefined;
let backing: HTMLImageElement | undefined;
function dropBacking() {
  backing?.remove();
  backing = undefined;
  if (!primed) return;
  const [image] = primed.pictures;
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
  if (!plate || !prepared.length || presented) return;
  const duration = plate.style.getPropertyValue("--guide-duration");
  const delay = -Math.max(0, performance.now() - onset) + "ms";
  const [image] = prepared;
  // A late picture keeps the stage still under the card's later sweep.
  if (image.complete && image.naturalWidth) {
    const card = awardCard(win);
    image.removeAttribute("data-entry-fade");
    primed = { win, pictures: prepared };
    dress(win, (card.usual ?? card).tone, !!s.bonusNotice);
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
  backing = picture(image.src);
  backing.className = "award-backing";
  backing.setAttribute("aria-hidden", "true");
  backing.style.setProperty("--guide-duration", duration);
  backing.style.animationDelay = delay;
  lcd.insertBefore(backing, award);
}
function removeCard() {
  presented = undefined;
  dropBacking();
  clearAwardFilm();
  title?.remove();
  title = undefined;
  stars.remove();
  for (const part of award.querySelectorAll(
    ":scope > :is(img, .award-plate, .session-gold)",
  ))
    part.remove();
  delete award.dataset.sessionWin;
  delete award.dataset.confirmed;
  delete award.dataset.restored;
  settleStoryWin();
  award.hidden = true;
  prepared = [];
}

// Fetched only once the card is on screen, so no request or delay can precede
// the announcement. It dissolves over the usual picture. Without it, or on a
// quick lever, that picture simply stays.
function showPremiere(id: GameState["premiere"]) {
  if (!id) return;
  const image = picture(asset(premieres[id].art + ".jpg"));
  image.className = "award-premiere";
  image.dataset.premiere = id;
  trim.before(image);
  image.decode().then(
    () => image.setAttribute("data-ready", ""),
    () => image.remove(),
  );
}

export function cancelAwardView(next?: Verdict) {
  // An accepted lever can use the same image already loading behind the
  // question. Recreating it here races the start of the light guide.
  const keep = next?.won && isPrepared(next) ? prepared : [];
  clearLightGuide();
  removeCard();
  for (const image of keep) image.onload = image.onerror = null;
  prepared = keep;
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
    if (document.querySelector("dialog[open]")) {
      clearAwardFilm();
      title?.hush();
    }
    return;
  }
  const kept = primed?.win === win ? primed.pictures : undefined;
  const handoff = !!kept || !!(backing?.complete && backing.naturalWidth);
  if (kept) presented = win;
  else if (!award.hidden) removeCard();
  if (lcd.querySelector(".light-guide")) clearLightGuide();
  presented = win;
  if (!kept) prepare(win);
  const card = awardCard(win);
  // Only a card that is still to turn begins with the usual picture.
  const [image, later] =
    kept ?? (fresh && !calm() ? prepared : prepared.slice(-1));
  if (kept) dropBacking();
  const { tone } = later ? (card.usual ?? card) : card;
  dress(win, tone, !!s.bonusNotice);
  award.toggleAttribute("data-restored", !fresh);
  useVerdictStill(award, win);
  // After the light guide the new still is already on screen. The card's
  // sweep must not uncover the stage from before the lever again.
  if (handoff)
    award.style.setProperty("--outgoing", 'url("' + image.src + '")');
  const sessionEntry = isSessionEntry(win);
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
  if (later) {
    later.style.opacity = "0";
    trim.before(later);
  }
  showPremiere(s.premiere);
  const plate = plateOf(card);
  if (plate) trim.before(plate);
  if (win.session || win.kind === "upper") trim.before(stars);
  if (fresh && win.session && !award.closest("main[data-calm]"))
    playSessionGold(award);
  award.hidden = false;
  title = awardTitle(award, card.heading, fresh, () => {
    if (!later) return;
    award.dataset.tone = card.tone;
    later.decode().then(
      () => {
        if (win !== presented) return;
        later.style.removeProperty("opacity");
        const dissolve = later.animate({ opacity: [0, 1] }, 100);
        dissolve.onfinish = () => image.remove();
      },
      () => {},
    );
  });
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
  const [image] = prepared;
  const onset = performance.now();
  playLightGuide({ tone: guideTone.session, onset, silent: true });
  const prime = () => {
    if (previewing && prepared[0] === image) holdBacking(s, win, onset);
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
