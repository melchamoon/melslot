import type { Party } from "./engine/types.ts";
import { festivalSections, sections } from "./engine/session-run.ts";
import { asset } from "./files.ts";
import "./styles/session-instruments.css";
import "./styles/session-answer.css";

const cuts = [
  ["intro", "beat", "strike"],
  ["solo", "finger", "bend"],
  ["fill", "reply", "groove"],
  ["together", "frets", "finale"],
];
const prompts = {
  extra: ["打ち鳴らせ…！", "響かせろ…！", "呼吸を合わせろ！", "咲き誇れ！！"],
  high: ["火をつけろ…！", "かき鳴らせ！", "応えてみせろ！", "限界を超えろ！！"],
  cz: [
    "リズムを掴め…！",
    "乗れるか…！？",
    "応えられるか…！？",
    "ひとつになれ！！",
  ],
};
const art = (kind: Party, name: string) =>
  asset("assets/" + (kind === "extra" ? "wa" : kind) + "-" + name + ".webp");
const rail = document.createElement("div");
rail.className = "star-path";
const marks = sections.map((name) => {
  const mark = document.createElement("span");
  mark.textContent = name;
  rail.append(mark);
  return mark;
});
const caption = document.createElement("div");
caption.className = "session-call";
const prompt = document.createElement("b");
caption.append(prompt);

function photo(kind: Party, cut: string) {
  const img = new Image();
  img.alt = "";
  img.src = art(kind, cut);
  img.dataset.cut = cut;
  return img;
}
function layer(parent: HTMLElement, name: string) {
  const el = document.createElement("div");
  el.className = name;
  parent.append(el);
  return el;
}
function answer(
  screen: HTMLElement,
  kind: Party,
  part: number,
  clear: boolean,
) {
  const fx = layer(screen, "session-answer");
  fx.toggleAttribute("data-clear", clear);
  if (clear) {
    for (const side of ["left", "right"]) {
      const panel = layer(fx, "split " + side);
      panel.style.backgroundImage = 'url("' + art(kind, "twin") + '")';
    }
    layer(fx, "slash");
    const words = layer(fx, "breakthrough");
    words.textContent = words.dataset.ink = "突破！";
  } else {
    for (const name of cuts[part].toReversed()) fx.append(photo(kind, name));
    layer(fx, "tape");
    layer(fx, "rewind");
    layer(fx, "retry").textContent = "もう一度！";
    layer(fx, "seek").append(document.createElement("i"));
  }
  fx.onanimationend = (event) => {
    if (event.target === fx) fx.remove();
  };
}

export function instrumentFrame(
  screen: HTMLElement,
  kind: Party,
  part: number,
  step: number,
  live: boolean,
  previous?: number,
) {
  const cut = cuts[part][Math.min(step, 2)];
  let picture = screen.querySelector<HTMLImageElement>(
    ":scope > img:last-of-type",
  );
  screen.querySelector(".session-answer")?.remove();
  if (picture?.dataset.cut !== cut || step === 0) {
    const old = picture;
    const img = photo(kind, cut);
    picture = img;
    screen.append(img);
    if (live) {
      img.setAttribute("data-enter", "");
      if (previous !== undefined) img.setAttribute("data-delay", "");
      const fade = img.animate([{ opacity: 0 }, { opacity: 1 }], 190);
      fade.onfinish = () => old?.remove();
    } else old?.remove();
  }
  if (step < 2) new Image().src = art(kind, cuts[part][step + 1]);
  if (step === 2 && part < cuts.length - 1) new Image().src = art(kind, "twin");
  if (step === 3) {
    // Keep the outgoing shot at its close crop underneath the next lever.
    picture.setAttribute("data-close", "");
    if (part < cuts.length - 1) new Image().src = art(kind, cuts[part + 1][0]);
    prompt.textContent = prompt.dataset.ink = prompts[kind][part];
    screen.append(caption);
    if (live)
      caption.animate(
        Array.from({ length: 23 }, (_, i) => ({
          translate: Math.sin((124 * i) / 66) * (1 - i / 22) * 2.3 + "cqw 0",
          opacity: Math.min(1, i / 8),
        })),
        333,
      );
  } else caption.remove();
  rail.style.setProperty("--progress", part * 25 + "%");
  marks.forEach((mark, i) => {
    const name = (kind === "extra" ? festivalSections : sections)[i];
    if (mark.textContent !== name) mark.textContent = name;
    mark.toggleAttribute("data-lit", i < part);
    mark.toggleAttribute("data-current", i === part);
    mark.ariaCurrent = i === part ? "step" : null;
  });
  screen.append(rail);
  if (previous !== undefined) answer(screen, kind, part, part > previous);
  if (live && kind !== "cz" && (step === 2 || step === 3)) {
    const sparks = layer(screen, "session-sparks");
    for (let i = 0; i < 20; i++) {
      const dot = document.createElement("i");
      const edge = i % 2;
      dot.style.left = (edge ? 78 : 22) + ((i % 5) - 2) * 3 + "%";
      dot.style.top = 47 + (i % 6) * 4 + "%";
      dot.style.background = edge ? "#92faff" : "#ffdb70";
      sparks.append(dot);
      dot.animate(
        [
          { opacity: 0 },
          { opacity: 1, offset: 0.15 },
          {
            opacity: 0,
            translate:
              (edge ? 1 : -1) * (4 + (i % 7) * 2) +
              "cqw -" +
              (8 + (i % 9) * 3) +
              "cqw",
          },
        ],
        { duration: 360 + (i % 7) * 34, delay: (i % 5) * 27, fill: "both" },
      );
    }
    sparks.animate([{ opacity: 1 }, { opacity: 1 }], 700).onfinish = () =>
      sparks.remove();
  }
  if (live && previous !== part) {
    const flash = layer(screen, "session-shimmer");
    const animation = flash.animate(
      previous === undefined
        ? [{ opacity: 0.44 }, { opacity: 0 }]
        : [{ opacity: 0 }, { opacity: 0.57 }, { opacity: 0 }],
      {
        duration: previous === undefined ? 250 : 340,
        delay: previous === undefined ? 0 : 40,
        fill: "both",
      },
    );
    animation.onfinish = () => flash.remove();
  }
}
