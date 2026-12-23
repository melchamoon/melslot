import { challenges } from "./engine/practice.ts";
import { asset } from "./files.ts";
import type { Track } from "./challenge-scenes.ts";
import { cardSlot, drawTitle, titleCard } from "./title-card.ts";
import "./styles/challenge-intro.css";

const songs = {
  drum: "stardust",
  guitar: "ultramarine",
  duo: "comet",
} as const;

export function isChallenge(id: string): id is Track {
  return Object.hasOwn(challenges, id);
}

export function challengeArt(track: Track) {
  return asset("assets/challenge-" + track + ".jpg");
}

function songTitle(track: Track) {
  const [name, , stars] = challenges[track];
  const card = titleCard(songs[track], [name]);
  card.classList.add("challenge-intro");
  card.dataset.track = track;
  const rating = document.createElement("span");
  rating.textContent = "★".repeat(stars) + "☆".repeat(3 - stars);
  rating.setAttribute("aria-label", "期待度 " + stars + " / 3");
  card.querySelector("strong")?.append(rating);
  return card;
}

/** The title over the picture of its song, outside of the game. */
export function challengePreview(track: Track) {
  const card = songTitle(track);
  card.classList.add("challenge-preview");
  const art = new Image();
  art.alt = "";
  art.src = challengeArt(track);
  card.prepend(art);
  const { ms } = drawTitle(card, songs[track]);
  return { card, ms };
}

const { show, clear } = cardSlot();
export { clear as clearChallengeIntro };

export function showChallengeIntro(track: Track) {
  const card = songTitle(track);
  card.setAttribute("aria-hidden", "true"); // Already announced by the HUD.
  card.onclick = clear;
  // The letters land on the strokes of the entrance that has just started.
  const { ms } = drawTitle(card, songs[track]);
  show({ card, ms });
}
