import type { Take } from "./chart.ts";
import type { Grade } from "./engine/types.ts";
// Scrolling notes use the music clock on every frame, not a pixel counter.
// The layout and hit windows therefore stay in sync at 60 and 120 Hz.
const palette = ["#ff3d75", "#52ffac", "#35cbff"];
const W = 720,
  H = 900;
const centers = [125, 360, 595];
const circle = Math.PI * 2;
function shape(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
}
function stamp(
  c: CanvasRenderingContext2D,
  word: string,
  y: number,
  size: number,
  color = "#fff",
) {
  c.save();
  c.translate(W / 2, y);
  c.transform(1, 0, -0.11, 1, 0, 0);
  c.fillStyle = color;
  c.font = "900 " + size + "px Dela,Arial,sans-serif";
  c.textAlign = "center";
  c.lineWidth = 9;
  c.lineJoin = "round";
  c.strokeStyle = "#190f3d";
  c.strokeText(word, 0, 0, 680);
  c.fillText(word, 0, 0, 680);
  c.restore();
}
export function buildField(
  canvas: HTMLCanvasElement,
  up: boolean,
  mirror = false,
) {
  const inks = mirror ? palette.slice().reverse() : palette;
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext("2d")!;
  const line = up ? 108 : H - 108;
  const speed = up ? 1 : -1;
  const backdrop = document.createElement("canvas");
  backdrop.width = W;
  backdrop.height = H;
  const b = backdrop.getContext("2d")!;
  b.fillStyle = "#0b0c23aa";
  b.fillRect(0, 0, W, H);
  for (const [i, x] of centers.entries()) {
    const g = b.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, inks[i] + (up ? "42" : "09"));
    g.addColorStop(1, inks[i] + (up ? "09" : "42"));
    b.fillStyle = g;
    b.fillRect(x - 116, 0, 232, H);
    b.fillStyle = "#ffffff27";
    b.fillRect(x + 115, 0, 2, H);
  }
  b.fillStyle = "#040219bb";
  b.fillRect(0, line - 24, W, 48);
  b.fillStyle = "#ccfeff";
  b.fillRect(0, line - 2, W, 4);
  b.fillStyle = "#493c8370";
  b.fillRect(0, up ? 0 : line + 24, W, 84);
  let bursts: { lane: number; when: number }[] = [];
  const press = [-1e4, -1e4, -1e4];
  return {
    strike(lane: number, ms: number, result: unknown) {
      press[lane] = ms;
      if (result) bursts.push({ lane, when: ms });
    },
    draw(
      take: Take,
      ms: number,
      step: number,
      horizon: number,
      feedback:
        | { when: number; result: Grade | "miss"; delta: number }
        | null
        | undefined,
      paused: boolean,
    ) {
      c.clearRect(0, 0, W, H);
      c.drawImage(backdrop, 0, 0);
      const yAt = (at: number) => line + (speed * (at - ms) * 794) / horizon;
      for (
        let k = Math.floor(ms / step);
        k < ms / step + horizon / step + 1;
        k++
      ) {
        const y = yAt(k * step);
        c.fillStyle = k % 4 === 0 ? "#cfdbff7d" : "#8fa2cd3d";
        c.fillRect(0, y - 1, W, k % 4 === 0 ? 4 : 2);
      }
      for (const [i, x] of centers.entries()) {
        const age = ms - press[i];
        const active = age >= 0 && age < 160;
        if (active) {
          c.fillStyle = inks[i];
          c.globalAlpha = 0.48 * (1 - age / 160);
          c.fillRect(x - 113, 0, 226, H);
          c.globalAlpha = 1;
        }
        c.fillStyle = inks[i] + (active ? "ed" : "83");
        shape(c, x - 99, line - 19, 198, 38, up ? 6 : 20);
        c.fillStyle = "#fff";
        c.fillRect(x - 98, line - 2, 196, 4);
      }
      for (let i = take.first; i < take.notes.length; i++) {
        const n = take.notes[i];
        if (n.ms > ms + horizon + 90) break;
        if (n.result) continue;
        const y = yAt(n.ms),
          x = centers[n.lane];
        const ink = inks[n.lane];
        c.fillStyle = "#080221";
        shape(c, x - 100, y - 21, 200, 47, up ? 7 : 22);
        c.fillStyle = ink;
        shape(c, x - 96, y - 18, 192, 37, up ? 4 : 18);
        c.fillStyle = "#16083944";
        shape(c, x - 87, y + 6, 174, 8, 4);
        c.fillStyle = "#fff";
        shape(c, x - 80, y - 12, 160, 7, 3);
        if (n.accent) {
          c.fillStyle = "#fff59e";
          c.strokeStyle = "#fffbbd";
          c.lineWidth = 4;
          c.beginPath();
          c.roundRect(x - 99, y - 22, 198, 45, up ? 7 : 22);
          c.stroke();
        }
      }
      bursts = bursts.filter(({ when }) => ms - when < 280);
      for (const { lane, when } of bursts) {
        const k = Math.min(1, Math.max(0, (ms - when) / 280));
        c.save();
        c.translate(centers[lane], line);
        c.globalAlpha = 1 - k;
        c.strokeStyle = inks[lane];
        c.lineWidth = 10 - 8 * k;
        c.beginPath();
        c.ellipse(0, 0, 50 + k * 103, 27 + k * 66, 0, 0, circle);
        c.stroke();
        for (let i = 0; i < 9; i++) {
          c.rotate(circle / 9);
          c.fillStyle = i % 2 ? "white" : inks[lane];
          c.fillRect(45 + 90 * k, 0, 28, 6);
        }
        c.restore();
      }
      if (ms < 0) {
        const left = Math.ceil(-ms / step);
        stamp(c, left > 4 ? "READY" : String(left), 480, 116, "#fff180");
      } else {
        const combo = take.stats.combo;
        if (combo) stamp(c, combo + " COMBO", up ? 636 : 274, 47, "#fff078");
        if (feedback && ms - feedback.when < 310) {
          const { result, delta } = feedback;
          const color = {
            perfect: "#ffef77",
            great: "#74fffa",
            good: "#ffc9fe",
            miss: "#ff6a87",
          }[result];
          const pos = up ? 715 : 368;
          stamp(c, result.toUpperCase(), pos, 64, color);
          if (Math.abs(delta) > 42 && result !== "miss")
            stamp(c, delta > 0 ? "SLOW" : "FAST", pos + 46, 31, "#fff");
        }
      }
      if (paused) {
        c.fillStyle = "#0a0720c2";
        c.fillRect(0, 0, W, H);
        stamp(c, "PAUSE", 467, 75, "#fff");
      }
    },
  };
}
