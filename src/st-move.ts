import { $ } from "./dom.ts";
import type { storyMove } from "./st-story.ts";

type Move = NonNullable<ReturnType<typeof storyMove>>;
const tones = [
  ["#e3f6ff", "#90caff", "#fff"],
  ["#ff964e", "#aeafff", "#fff4be"],
  ["#ff669a", "#ffc432", "#ffed69", "#55ffbe", "#55eaff", "#879cff", "#e884ff"],
];
const glows = ["#effaff,#97c8ff88", "#fffbd9,#ff935c88", "#fffdff,#fa8cff88"];
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const out = (x: number) => 1 - (1 - clamp(x)) ** 3;
const smooth = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x));
const pulse = (x: number, w: number) => Math.exp(-((x / w) ** 2));
const glyphWidth = 6.7 * 0.94;
const motion = matchMedia("(prefers-reduced-motion: reduce)");

let primed = false;
export function primeMoveFont() {
  if (primed) return;
  primed = true;
  void document.fonts.load('24px "Reggae One"').catch(() => {});
}

export function moveHeading(heading: HTMLElement) {
  const light = document.createElement("div");
  light.className = "st-move-light";
  const sparks = document.createElement("canvas");
  sparks.className = "st-move-sparks";
  sparks.width = 1120;
  sparks.height = 630;
  for (const el of [light, sparks]) {
    el.hidden = true;
    el.setAttribute("aria-hidden", "true");
    heading.before(el);
  }
  const ctx = sparks.getContext("2d");
  let raf = 0;
  let settle: (() => void) | undefined;

  function finish() {
    cancelAnimationFrame(raf);
    raf = 0;
    settle?.();
    settle = undefined;
    light.hidden = sparks.hidden = true;
    ctx?.clearRect(0, 0, 1120, 630);
    delete heading.dataset.moving;
  }
  document.addEventListener("visibilitychange", finish);
  $("panel").addEventListener("toggle", () => {
    if ($("panel").open) finish();
  });
  motion.addEventListener("change", finish);

  function show(move: Move | undefined, fresh: boolean, fallback: string) {
    finish();
    heading.replaceChildren();
    heading.removeAttribute("aria-label");
    heading.removeAttribute("role");
    delete heading.dataset.face;
    if (!move) {
      heading.textContent = fallback;
      return;
    }
    heading.dataset.face = String(move.face);
    heading.setAttribute("role", "img");
    heading.setAttribute("aria-label", move.title);
    const chars = Array.from(move.title, (c) => {
      const el = document.createElement("i");
      el.dataset.c = el.textContent = c;
      el.setAttribute("aria-hidden", "true");
      heading.append(el);
      return el;
    });
    const { split, face } = move;
    const n = chars.length;
    const complete = 450;
    const spacing = (complete - 25 - 105) / Math.max(1, n - 1);
    const merge = Math.max(435, complete + 145);
    const end = merge + 280;
    const fx = 96 - (n * glyphWidth + 4) / 2;
    const fy = 56.25 * 0.97 - (6.7 * 1.24) / 2;

    function draw(t: number, effects: boolean) {
      heading.style.setProperty(
        "--plate-scale",
        String(out((t - end + 145) / 180)),
      );
      chars.forEach((el, j) => {
        const dx = (j - (n - 1) / 2) * glyphWidth;
        const top = j < split;
        const side = top ? -1 : 1;
        const first = top ? 0 : split;
        const last = top ? split - 1 : n - 1;
        const step = Math.min(17, 85 / (last - first + 1));
        const offset = (j - (first + last) / 2) * step;
        const age = t - 25 - j * spacing;
        const v = 1 - out(age / 105);
        const d = smooth((t - merge - (top ? 0 : 35)) / 245);
        const x = 50 + side * 4 + offset + side * 19 * v;
        const y = 28 + side * 10 - offset * 0.105 + side * 7 * v;
        const k = 1 - d;
        const scale = 1 + ((step / 6.3) * (1 + 0.43 * v) - 1) * k;
        const angle = (-6 + side * 13 * v) * k - 2 * d;
        const tx = (x - fx - dx) * k;
        const ty = (y - fy) * k - dx * 0.035 * d;
        el.style.transform =
          "translate(" +
          tx +
          "cqw," +
          ty +
          "cqw) rotate(" +
          angle +
          "deg) skewX(-10deg) " +
          "scale(" +
          scale +
          "," +
          scale * (1 + k * 0.09) +
          ")";
        el.style.opacity = String(clamp(age / 20));
        const glow = pulse(age - 59, 39) + 0.45 * pulse(t - complete - 24, 52);
        el.style.filter =
          glow > 0.02 ? "brightness(" + (1 + 0.62 * glow) + ")" : "none";
      });
      if (!effects) return;
      const hit = complete - 32;
      const progress = smooth((t - end + 265) / 265);
      const cx = 50 + (fx - 50) * progress;
      const cy = 50 + ((fy / 56.25) * 100 - 50) * progress;
      light.style.background =
        "radial-gradient(ellipse 63% 68% at " +
        cx +
        "% " +
        cy +
        "%," +
        glows[face] +
        " 40%,transparent 98%)";
      light.style.opacity = String(
        0.95 * pulse(t - hit, 72) + 0.65 * pulse(t - end, 56),
      );
      if (ctx) particles(ctx, t, hit, end, fx, fy, face);
    }

    settle = () => draw(end + 800, false);
    if (!fresh || motion.matches) {
      finish();
      return;
    }
    heading.dataset.moving = "";
    light.hidden = sparks.hidden = false;
    const start = performance.now();
    function tick(now: number) {
      if (
        document.hidden ||
        $("panel").open ||
        heading.closest("[data-calm]")
      ) {
        finish();
        return;
      }
      const t = now - start;
      if (t >= end + 500) {
        finish();
        return;
      }
      draw(t, true);
      raf = requestAnimationFrame(tick);
    }
    draw(0, true);
    raf = requestAnimationFrame(tick);
  }
  return { show, finish };
}

function particles(
  ctx: CanvasRenderingContext2D,
  t: number,
  hit: number,
  end: number,
  fx: number,
  fy: number,
  face: number,
) {
  ctx.clearRect(0, 0, 1120, 630);
  ctx.globalCompositeOperation = "lighter";
  const tone = tones[face];
  function spark(x: number, y: number, r: number, a: number, c: string) {
    ctx.globalAlpha = clamp(a);
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 2 * Math.PI);
    ctx.fill();
  }
  for (let k = 0; k < 240; k++) {
    const f = (k * 0.618034) % 1,
      g = (k * 0.414214) % 1,
      h = (k * 0.73205) % 1;
    const land = k >= 165;
    const v =
      (t - (land ? end - 45 : hit - 105) - g * 95) /
      (land ? 290 + h * 160 : 415 + h * 310);
    if (v < 0 || v >= 1) continue;
    const angle = f * 6.283;
    const dist = (land ? 48 + g * 285 : 180 + g * 600) * out(v);
    const x = land
      ? fx * 11.2 + Math.cos(angle) * dist
      : 560 + (k % 2 ? 1 : -1) * dist;
    const y = land
      ? fy * 11.2 + Math.sin(angle) * dist * 0.78 + 95 * v * v
      : 315 + (f - 0.5) * dist * 1.4;
    const a = (1 - v) ** 1.3,
      r = 1 + h * 4;
    spark(x, y, r * 3, a * 0.12, tone[k % tone.length]);
    spark(x, y, r, a, face === 2 ? tone[k % 7] : tone[2]);
  }
}
