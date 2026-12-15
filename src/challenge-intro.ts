import { $ } from "./dom.ts";
import { challenges } from "./engine/practice.ts";
import { asset } from "./files.ts";
import type { Track } from "./challenge-scenes.ts";
import "./styles/challenge-intro.css";

export const challengeIntroMs = 1100;

export function isChallenge(id: string): id is Track {
  return Object.hasOwn(challenges, id);
}

export function challengeArt(track: Track) {
  return asset("assets/challenge-" + track + ".jpg");
}

export function challengeTitle(track: Track, preview = false) {
  const [name, , stars] = challenges[track];
  const card = document.createElement("div");
  card.className = "challenge-intro";
  card.dataset.track = track;
  const title = document.createElement("div");
  title.className = "challenge-title";
  const words = document.createElement("b");
  words.textContent = name;
  const rating = document.createElement("span");
  rating.textContent = "★".repeat(stars) + "☆".repeat(3 - stars);
  rating.setAttribute("aria-label", "期待度 " + stars + " / 3");
  title.append(words, rating);
  if (preview) {
    card.classList.add("challenge-preview");
    const art = new Image();
    art.alt = "";
    art.src = challengeArt(track);
    card.append(art);
  } else card.setAttribute("aria-hidden", "true"); // Already announced by the HUD.
  card.append(title);
  return card;
}

const motion = matchMedia("(prefers-reduced-motion: reduce)");
let current: HTMLElement | undefined;
let timer: ReturnType<typeof setTimeout>;

export function clearChallengeIntro() {
  clearTimeout(timer);
  current?.remove();
  current = undefined;
}

motion.addEventListener("change", clearChallengeIntro);

export function showChallengeIntro(track: Track) {
  clearChallengeIntro();
  if (motion.matches) return;
  current = challengeTitle(track);
  current.onclick = clearChallengeIntro;
  $("backdrop").after(current);
  timer = setTimeout(clearChallengeIntro, challengeIntroMs);
}
