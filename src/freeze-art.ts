import { asset } from "./files.ts";
import type { Plan } from "./freeze-plan.ts";

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const photos = new Map<string, HTMLImageElement>();
function photo(name: string) {
  let image = photos.get(name);
  if (!image) {
    image = new Image();
    image.src = asset("assets/" + name + ".jpg");
    photos.set(name, image);
  }
  return image;
}
export function freezeArt(canvas: HTMLCanvasElement, plan: Plan) {
  const { won, duration, room } = plan;
  const festival = room === "paper";
  const ctx = canvas.getContext("2d")!;
  canvas.width = 960;
  canvas.height = 540;
  const stage = photo(
    { studio: "session", high: "session-high", paper: "wagakki" }[room],
  );
  const duo = photo(festival ? "wagakki-win" : "session-win");
  const left = festival ? stage : photo("cut-drum");
  const right = festival ? stage : photo("cut-string");
  const calm =
    !!document.querySelector("main[data-calm]") ||
    matchMedia("(prefers-reduced-motion: reduce)").matches;
  function picture(
    image: HTMLImageElement,
    zoom: number,
    x = 0.5,
    y = 0.5,
    cx = 480,
    cy = 270,
  ) {
    if (!image.complete || !image.naturalWidth) return;
    const w = zoom * 960,
      h = zoom * 540;
    ctx.drawImage(
      image,
      Math.min(0, Math.max(960 - w, cx - w * x)),
      Math.min(0, Math.max(540 - h, cy - h * y)),
      w,
      h,
    );
  }
  function portrait(first: boolean, split = false) {
    picture(
      first ? left : right,
      festival ? 1.9 : 1.32,
      festival ? (first ? 0.23 : 0.69) : first ? 0.49 : 0.65,
      festival ? 0.36 : first ? 0.54 : 0.36,
      split ? (first ? 246 : 710) : 480,
      206,
    );
  }
  function lockArt(first: boolean) {
    if (first || plan.color === "green") {
      portrait(first);
      return;
    }
    for (const side of [0, 960]) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(side, 0);
      ctx.lineTo(540, 0);
      ctx.lineTo(420, 540);
      ctx.lineTo(side, 540);
      ctx.clip();
      portrait(side === 0, true);
      ctx.restore();
    }
    ctx.beginPath();
    ctx.moveTo(540, 0);
    ctx.lineTo(420, 540);
    ctx.strokeStyle = "#fff6cb";
    ctx.lineWidth = 6;
    ctx.stroke();
  }
  function label(
    text: string,
    y: number,
    size: number,
    ink = "#fff",
    border = "#382455",
  ) {
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.font = `900 ${size}px "RocknRoll", "Melslot Sans"`;
    ctx.shadowColor = border;
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 5;
    ctx.lineWidth = size * 0.19;
    ctx.strokeStyle = border;
    ctx.strokeText(text, 480, y, 914);
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.fillStyle = ink;
    ctx.fillText(text, 480, y, 914);
    ctx.restore();
  }
  function flash(ms: number, length = 190) {
    if (ms < 0 || ms > length) return;
    ctx.save();
    ctx.globalAlpha = (calm ? 0.32 : 0.95) * (1 - ms / length) ** 2;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, 960, 540);
    ctx.restore();
  }
  const second = plan.locks[1] ?? Infinity;
  let held: number | undefined;
  return (t: number) => {
    const after = t - duration;
    const locked = t >= 0 && after < (won ? 0 : 240);
    const onset = t < second ? 0 : second;
    if (locked && held === onset) return;
    ctx.clearRect(0, 0, 960, 540);
    picture(stage, 1);
    if (t < 0) return;
    if (locked) {
      // Dissolve between fixed compositions only at the reel impulses.
      const mix = clamp((t - onset) / 100);
      if (mix < 1 && onset === second) lockArt(true);
      ctx.save();
      ctx.globalAlpha = mix;
      lockArt(onset === 0);
      ctx.restore();
      if (mix === 1 && left.naturalWidth && (onset === 0 || right.naturalWidth))
        held = onset;
      return;
    }
    if (won) {
      picture(duo, 1 + (calm ? 0 : clamp(after / 2200) * 0.12));
      label(
        festival ? "響き合った！" : "音が重なった！",
        437,
        87,
        "#ffef9e",
        "#a32a42",
      );
      flash(after, 400);
      return;
    }
    label("セッション継続", 454, 66);
    flash(after - 240, 145);
  };
}
