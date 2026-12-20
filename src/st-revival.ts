import { playSample } from "./audio.ts";
import { element } from "./dom.ts";
import { storyStill } from "./verdict-still.ts";
import type { Technique } from "./engine/types.ts";
import type { Revival } from "./st-revival-plan.ts";
import "./styles/st-revival.css";

const sounds = {
  rewind: "reveal",
  encore: "rise",
  all: "overlayIntroDOne",
  break: "driveBlackout",
  rescue: "hotCut",
  pulse: "overlayIntroBOne",
} as const;

const lines = {
  encore: "アンコール！",
  all: "全員集合！",
  break: "まだまだぁ！！",
  rescue: "私がいるよ！",
  pulse: "再始動！",
  rewind: "今のはノーカン！",
};

function animate(
  node: HTMLElement,
  frames: Keyframe[],
  delay: number,
  duration: number,
) {
  node.animate(frames, { delay, duration, fill: "both", easing: "ease-out" });
}

function audience(layer: HTMLElement, all: boolean) {
  const colors = all
    ? ["#ff568d", "#ffca34", "#52ff9b", "#66dfff", "#ce83ff"]
    : ["#ffbd39", "#fff5ad", "#ff873e"];
  for (let i = 0; i < 64; i++) {
    const stick = document.createElement("i");
    stick.style.left = ((i * 37) % 101) + "%";
    stick.style.bottom = ((i * 23) % 11) - (all ? 10 : 6) + "%";
    stick.style.color = colors[i % colors.length];
    const angle = ((i * 47) % 55) - 27;
    animate(
      stick,
      [
        { opacity: 0, transform: "translateY(110%)" },
        { opacity: 1, transform: "rotate(" + angle + "deg)", offset: 0.32 },
        { transform: "rotate(" + -angle + "deg) translateY(-25%)" },
      ],
      (i * 43) % 310,
      870,
    );
    layer.append(stick);
  }
}

// Adjacent shards share the same jagged edge until the impact.
function shatter(layer: HTMLElement, still: string) {
  const edges = Array.from({ length: 14 }, (_, i) => {
    const a = (i * Math.PI) / 7;
    return [12, 24, 85].map((r, j) => {
      const t = a + Math.sin(i * 13 + j * 4) * 0.105;
      return 48 + r * Math.cos(t) + "% " + (45 + 1.77 * r * Math.sin(t)) + "%";
    });
  });
  edges.forEach((edge, i) => {
    const shard = document.createElement("div");
    shard.style.backgroundImage = still;
    shard.style.clipPath =
      "polygon(48% 45%," +
      [...edge, ...edges[(i + 1) % edges.length].slice().reverse()].join(",") +
      ")";
    const a = ((i + 0.5) * Math.PI) / 7;
    const shift = (n: number) =>
      "translate(" + Math.cos(a) * n + "%," + Math.sin(a) * n * 1.77 + "%)";
    animate(
      shard,
      [
        { transform: "none" },
        { transform: shift(0.7), offset: 0.09 },
        { transform: shift(1.1), offset: 0.32, easing: "ease-in" },
        { transform: shift(85) + " rotate(" + (i % 2 ? 45 : -45) + "deg)" },
      ],
      0,
      770,
    );
    layer.append(shard);
  });
}

export function startRevival(
  kind: Revival,
  prior: Technique,
  next: Technique,
  finish: () => void,
) {
  const layer = document.createElement("div");
  layer.className = "st-revival";
  layer.dataset.kind = kind;
  const art = document.createElement("div");
  const still = storyStill(prior, document.baseURI, "fail");
  const close = storyStill(next, document.baseURI, "close");
  art.style.backgroundImage = close;
  layer.append(art);
  switch (kind) {
    case "all":
    case "encore":
      art.style.backgroundImage = storyStill(
        kind === "all" ? 9 : 3,
        document.baseURI,
        kind === "all" ? "close" : "move",
      );
      animate(
        art,
        [
          { opacity: 0 },
          { opacity: 1, offset: 0.5 },
          { opacity: 1, scale: 1.12 },
        ],
        90,
        1110,
      );
      audience(layer, kind === "all");
      break;
    case "break":
      animate(art, [{ opacity: 0 }, { opacity: 1, scale: 1.08 }], 315, 440);
      shatter(layer, still);
      break;
    case "rescue":
      art.style.backgroundImage = storyStill(
        prior % 3 === 1 ? 2 : 1,
        document.baseURI,
        "close",
      );
      animate(
        art,
        [
          {
            clipPath: "polygon(110% 0,130% 0,100% 100%,90% 100%)",
            translate: "35% 0",
          },
          {
            clipPath: "polygon(34% 0,100% 0,100% 100%,14% 100%)",
            translate: "0 0",
            offset: 0.32,
          },
          { clipPath: "polygon(0 0,100% 0,100% 100%,0 100%)" },
        ],
        0,
        1060,
      );
      break;
    case "pulse":
      animate(
        art,
        [
          { clipPath: "inset(48% 0 52%)" },
          { clipPath: "inset(36% 0 39%)", offset: 0.23 },
          { clipPath: "inset(0)", scale: 1.16 },
        ],
        420,
        690,
      );
      for (const delay of [0, 420]) {
        const ring = document.createElement("span");
        layer.append(ring);
        animate(
          ring,
          [
            { opacity: 1, scale: 0.15 },
            { opacity: 0, scale: 1.45 },
          ],
          delay,
          510,
        );
      }
      break;
    case "rewind":
      art.style.backgroundImage = storyStill(prior, document.baseURI, "close");
      animate(art, [{ opacity: 0 }, { opacity: 1 }], 260, 260);
      for (let i = 0; i < 18; i++) {
        const strip = document.createElement("div");
        strip.style.backgroundImage = i % 2 ? still : art.style.backgroundImage;
        strip.style.clipPath =
          "inset(" + i * 5.55 + "% 0 " + (94.4 - i * 5.55) + "% 0)";
        animate(
          strip,
          [
            { translate: "0 0" },
            { translate: "-22% 0" },
            { translate: "6% 0" },
            { translate: "-100% 0" },
          ],
          (i % 4) * 49,
          540,
        );
        layer.append(strip);
      }
      break;
  }
  const title = document.createElement("b");
  title.textContent = lines[kind];
  if (kind === "all") {
    const call = document.createElement("small");
    call.textContent = "アンコール！";
    title.append(call);
  }
  layer.append(title);
  animate(
    title,
    [
      { opacity: 0, translate: "0 6cqw", scale: 0.56 },
      { opacity: 1, translate: "0 0", scale: 1 },
    ],
    kind === "pulse" ? 740 : kind === "break" ? 545 : 390,
    195,
  );
  element(".lcd").append(layer);
  playSample(sounds[kind]);
  const timer = window.setTimeout(() => {
    layer.remove();
    finish();
  }, 1200);
  return () => {
    clearTimeout(timer);
    layer.remove();
  };
}
