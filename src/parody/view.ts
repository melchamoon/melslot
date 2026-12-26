import { parodyChannels } from "../audio.ts";
import { asset } from "../files.ts";
import { element } from "../dom.ts";
import { lastTurn, type Parody } from "../engine/parody.ts";
import type { GameState } from "../engine/types.ts";
import library from "./library.json";
import { player } from "./player.js";
import { titles } from "./titles.ts";
import "./view.css";

let fonts: Promise<unknown> | undefined;
function typography() {
  return (fonts ??= Promise.all(
    ["KitDela", "KitDot", "KitRock"].map(async (name) => {
      const face = new FontFace(
        name,
        'url("' + asset("fonts/" + name + ".woff2") + '")',
      );
      document.fonts.add(await face.load());
    }),
  ));
}
async function prepare(canvas: HTMLCanvasElement, p: Parody) {
  const data = library[p.id],
    bus = parodyChannels();
  const images: Record<string, HTMLImageElement> = {};
  const effects: Record<string, AudioBuffer> = {},
    music: Record<string, AudioBuffer> = {};
  const pack = bus.ac
    ? fetch(asset("audio/" + p.id + ".parody"))
        .then((r) => r.arrayBuffer())
        .catch(() => null)
    : null;
  async function load(bank: typeof effects, k: string, range: unknown) {
    const audio = await pack;
    if (!audio || !Array.isArray(range)) return;
    const [start, length]: unknown[] = range;
    if (typeof start !== "number" || typeof length !== "number") return;
    bank[k] = await bus.ac.decodeAudioData(audio.slice(start, start + length));
  }
  await Promise.all([
    typography(),
    ...Object.entries(data.img).map(([k, file]) => {
      const image = (images[k] = new Image());
      image.src = asset(file);
      return image.decode();
    }),
    ...Object.entries(data.sfx).map(([k, v]) =>
      load(effects, k, v[0]).catch(() => {}),
    ),
    ...Object.entries(data.bgm).map(([k, v]) =>
      load(music, k, v[0]).catch(() => {}),
    ),
  ]);
  return player(canvas, data, p.route, images, effects, music, bus);
}
const screen = element(".lcd");
let previous: GameState | undefined;
let current:
  | { canvas: HTMLCanvasElement; p: Parody; film?: ReturnType<typeof player> }
  | undefined;
export function showParody(s: GameState, aligning: boolean) {
  const restore = previous !== s;
  previous = s;
  const p = s.parody;
  // The winning lever consumes the parody. Keep its canvas under the guide
  // until the award card takes over, without restarting the final cut.
  if (
    aligning &&
    !restore &&
    !p &&
    s.spin?.verdict?.won &&
    current &&
    current.p.id !== "shop" &&
    lastTurn(current.p)
  ) {
    current.canvas.dataset.outgoing = "";
    current.film?.mute();
    return;
  }
  const visible = p && !s.resultBet;
  if (
    current &&
    (!visible ||
      restore ||
      current.p.id !== p.id ||
      current.p.route !== p.route)
  ) {
    current.film?.stop();
    current.canvas.remove();
    current = undefined;
  }
  if (!visible) return;
  if (current) {
    if (current.p.turn !== p.turn) {
      current.p = p;
      current.canvas.dataset.turn = String(p.turn);
      current.film?.play(p.turn, false);
    }
    return;
  }
  const canvas = document.createElement("canvas");
  canvas.width = 1600;
  canvas.height = 900;
  canvas.id = "parody";
  canvas.dataset.id = p.id;
  canvas.dataset.turn = String(p.turn);
  canvas.setAttribute("aria-label", titles[p.id]);
  current = { canvas, p };
  void prepare(canvas, p).then((film) => {
    if (current?.canvas !== canvas) return;
    current.film = film;
    const outgoing = canvas.hasAttribute("data-outgoing");
    if (outgoing) film.mute();
    film.play(current.p.turn, outgoing || (restore && current.p === p));
    screen.append(canvas);
    if (!restore && !outgoing)
      canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140 });
  });
}
