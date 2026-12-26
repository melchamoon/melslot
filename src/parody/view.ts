import { parodyChannels } from "../audio.ts";
import { asset } from "../files.ts";
import { element } from "../dom.ts";
import { lastTurn, type Parody } from "../engine/parody.ts";
import type { GameState } from "../engine/types.ts";
import library from "./library.json";
import { player } from "./player.js";
import { titles } from "./titles.ts";
import { returnToBonus } from "./shop-return.ts";
import "./view.css";

let fonts: Promise<unknown> | undefined;
function typography() {
  return (fonts ??= Promise.allSettled(
    ["KitDela", "KitDot", "KitRock"].map(async (name) => {
      const face = new FontFace(
        name,
        'url("' + asset("fonts/" + name + ".woff2") + '")',
      );
      document.fonts.add(await face.load());
    }),
  ));
}
type Bank = Record<string, AudioBuffer>;
async function loadSound(
  id: Parody["id"],
  ac: AudioContext,
  effects: Bank,
  music: Bank,
) {
  const data = library[id];
  const audio = await fetch(asset("audio/" + id + ".parody"))
    .then((r) => (r.ok ? r.arrayBuffer() : null))
    .catch(() => null);
  if (!audio) return;
  const load = async (bank: Bank, k: string, range: unknown) => {
    if (!Array.isArray(range)) return;
    const [start, length]: unknown[] = range;
    if (typeof start !== "number" || typeof length !== "number") return;
    bank[k] = await ac.decodeAudioData(audio.slice(start, start + length));
  };
  await Promise.allSettled([
    ...Object.entries(data.sfx).map(([k, v]) => load(effects, k, v[0])),
    ...Object.entries(data.bgm).map(([k, v]) => load(music, k, v[0])),
  ]);
}
async function prepare(canvas: HTMLCanvasElement, p: Parody) {
  const data = library[p.id];
  const images: Record<string, HTMLImageElement> = {};
  const effects: Bank = {},
    music: Bank = {};
  const bus = parodyChannels();
  // The drawing helpers skip missing pictures. Keep the other cuts playable.
  await Promise.allSettled([
    typography(),
    ...Object.entries(data.img).map(([k, file]) => {
      const image = (images[k] = new Image());
      image.src = asset(file);
      return image.decode();
    }),
    bus.ac && loadSound(p.id, bus.ac, effects, music),
  ]);
  const film = player(canvas, data, p.route, images, effects, music, bus);
  // A restored or muted canvas can precede the gesture that opens Web Audio.
  // Connect the same player without replaying the cut or its opening effects.
  function listen() {
    if (bus.ac) return;
    const channels = parodyChannels();
    if (!channels.ac) return;
    Object.assign(bus, channels);
    void loadSound(p.id, channels.ac, effects, music).then(() =>
      film.resumeMusic(),
    );
  }
  return { ...film, listen };
}
const screen = element(".lcd");
let endReturn: (() => void) | undefined;
let previous: GameState | undefined;
let current:
  | {
      canvas: HTMLCanvasElement;
      p: Parody;
      ready: Promise<void>;
      film?: Awaited<ReturnType<typeof prepare>>;
    }
  | undefined;
// firstView can find DOM pictures, but not those drawn into the canvas.
export function parodyPainted() {
  return current?.ready;
}
// Include the first cut's loading time. A restored game starts on its
// completed frame, so its first paint releases the lever immediately.
export function parodyPlaying() {
  return !!current && (current.film?.playing() ?? true);
}
export function showParody(
  s: GameState,
  aligning: boolean,
  done: () => void,
  skipEffects = false,
) {
  const restore = previous !== s;
  if (restore || s.parody || !s.spin || s.mode !== "bonus") {
    endReturn?.();
    endReturn = undefined;
  }
  previous = s;
  const p = s.parody;
  let finalCut: HTMLCanvasElement | undefined;
  // The winning lever consumes the parody. Keep its canvas under the guide
  // until the award card takes over, without restarting the final cut.
  if (
    !restore &&
    !p &&
    s.spin?.verdict?.won &&
    current &&
    current.p.id !== "shop" &&
    lastTurn(current.p)
  ) {
    if (aligning) {
      current.canvas.dataset.outgoing = "";
      current.film?.mute();
      return undefined;
    }
    // Keep the painted pixels for a late award image, without encoding them.
    if (current.canvas.isConnected) finalCut = current.canvas;
  }
  const visible = p && !s.resultBet && !skipEffects;
  if (
    current &&
    (!visible ||
      restore ||
      current.p.id !== p.id ||
      current.p.route !== p.route)
  ) {
    current.film?.stop();
    current.canvas.remove();
    if (
      !restore &&
      !p &&
      s.spin &&
      s.mode === "bonus" &&
      current.p.id === "shop" &&
      lastTurn(current.p) &&
      current.film?.rewardTag
    )
      endReturn = returnToBonus(
        screen,
        current.canvas,
        current.film.rewardTag(),
        current.p.route === "mai",
      );
    current = undefined;
  }
  if (!visible) return finalCut;
  if (current) {
    current.film?.listen();
    if (current.p.turn !== p.turn) {
      current.p = p;
      current.canvas.dataset.turn = String(p.turn);
      current.film?.play(p.turn, false, done);
    }
    return undefined;
  }
  const canvas = document.createElement("canvas");
  canvas.width = 1600;
  canvas.height = 900;
  canvas.id = "parody";
  canvas.dataset.id = p.id;
  canvas.dataset.turn = String(p.turn);
  canvas.setAttribute("aria-label", titles[p.id]);
  const ready = prepare(canvas, p).then((film) => {
    if (current?.canvas !== canvas) return;
    current.film = film;
    const outgoing = canvas.hasAttribute("data-outgoing");
    if (outgoing) film.mute();
    else film.listen();
    film.play(current.p.turn, outgoing || (restore && current.p === p), done);
    screen.append(canvas);
    if (!restore && !outgoing)
      canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140 });
  });
  current = { canvas, p, ready };
  return undefined;
}
