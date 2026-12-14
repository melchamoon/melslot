import { asset } from "./files.ts";
import "./styles/blue-montage.css";

// The blue seven's reverse spin flashes through the illustrations met
// before any bonus: the ordinary places, the conversations on the way
// backstage, practice, the 3G songs and both sessions. AT, ST, bonus,
// DUAL DRIVE and result art never appear here.
export const montage = [
  "night",
  "arcade",
  "credit",
  "selection",
  "ready",
  "green-room",
  "night-park",
  "rooftop",
  "cue-curtain",
  "cue-hands",
  "cue-stick",
  "cue-park",
  "backstage",
  "practice",
  "frets",
  "rehearsal",
  "challenge-drum",
  "challenge-guitar",
  "challenge-duo",
  "wagakki",
  "session",
] as const;
// The last picture holds until the sevens land.
const run = 2520;
const flash = 45;
// The held last picture whitens out before the sevens land, and the white
// then fades off the SKY HIGH BONUS screen.
const whiten = 280;
const clear = 420;
const pictures = new Map<string, HTMLImageElement>();

function picture(name: string) {
  let image = pictures.get(name);
  if (!image) {
    image = new Image();
    image.alt = "";
    image.decoding = "async";
    image.fetchPriority = "low";
    image.src = asset("assets/" + name + ".jpg");
    pictures.set(name, image);
  }
  return image;
}
// Warm the pictures before the seven lever, so the first cuts are drawn.
export function prepareMontage() {
  for (const name of montage) picture(name);
}

// Every animation spans the whole reverse spin, so the reel clock can
// pause, resume or finish them like the strips.
export function playMontage(lcd: Element, landing: number) {
  const layer = document.createElement("div");
  layer.className = "blue-montage";
  layer.setAttribute("aria-hidden", "true");
  const slot = Math.min(run, landing) / montage.length;
  const moves: Animation[] = [];
  const at = (ms: number) => Math.min(1, ms / landing);
  const glare = document.createElement("i");
  const flashes: Keyframe[] = [{ offset: 0, opacity: 0 }];
  montage.forEach((name, i) => {
    const image = new Image();
    image.alt = "";
    image.src = picture(name).src;
    layer.append(image);
    const start = at(i * slot);
    const end = i === montage.length - 1 ? 1 : at((i + 1) * slot);
    moves.push(
      image.animate(
        [
          { offset: 0, opacity: 0 },
          { offset: start, opacity: 0, scale: 1.14 },
          { offset: start, opacity: 1, scale: 1.14 },
          { offset: end, opacity: 1, scale: 1 },
          { offset: end, opacity: 0, scale: 1 },
          { offset: 1, opacity: 0 },
        ],
        { duration: landing, fill: "both" },
      ),
    );
    flashes.push(
      { offset: start, opacity: 0 },
      { offset: start, opacity: 0.9 },
      { offset: at(i * slot + flash), opacity: 0 },
    );
  });
  flashes.push(
    { offset: at(landing - whiten), opacity: 0 },
    { offset: 1, opacity: 1 },
  );
  layer.append(glare);
  moves.push(glare.animate(flashes, { duration: landing, fill: "both" }));
  lcd.append(layer);
  return {
    moves,
    remove() {
      for (const move of moves) move.cancel();
      layer.remove();
    },
    // Keep only the white and fade it out over what lies beneath.
    fade() {
      for (const move of moves) move.cancel();
      layer.replaceChildren(glare);
      layer.classList.add("fading");
      layer
        .animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: clear,
          easing: "ease-out",
          fill: "forwards",
        })
        .finished.then(
          () => layer.remove(),
          () => layer.remove(),
        );
    },
  };
}
