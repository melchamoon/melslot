import { bonusTracks } from "./bonus-track.ts";

type Brush = CanvasRenderingContext2D;
export interface Lighting {
  finish: boolean;
  stops: number;
  gain: number;
  last: boolean;
}

// Stable spacing across redraws, independent of the game's random draws.
function fraction(n: number) {
  const v = Math.sin(n * 78.233 + 3) * 43758.5453;
  return v - Math.floor(v);
}

function glow(c: Brush, x: number, y: number, radius: number, color: string) {
  const light = c.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, color);
  light.addColorStop(1, color.slice(0, 7) + "00");
  c.fillStyle = light;
  c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function beam(
  c: Brush,
  x: number,
  y: number,
  endX: number,
  endY: number,
  width: number,
  color: string,
) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(endX, endY);
  c.stroke();
}

function audience(c: Brush, time: number, gold: boolean) {
  for (let i = 0; i < 115; i++) {
    const x = fraction(i) * 960;
    const y = 484 + fraction(i + 200) * 65;
    const swing = 12 * Math.sin(time * 4 + i);
    const color = gold ? "#ffc441" : x < 480 ? "#ff2454" : "#1cafff";
    c.fillStyle = "#010210";
    c.beginPath();
    c.arc(x, y, 10, 0, 2 * Math.PI);
    c.fill();
    c.fillRect(x - 13, y + 9, 26, 55);
    beam(c, x + 8, y + 20, x + 18 + swing, y - 19, 7, "#010210");
    beam(c, x + 18 + swing, y - 19, x + 23 + swing * 1.5, y - 40, 6, color);
    beam(c, x + 18 + swing, y - 19, x + 23 + swing * 1.5, y - 40, 2, "#fffddb");
  }
}

function stageSide(c: Brush, right: boolean, time: number, scene: Lighting) {
  const gold = scene.finish;
  const color = gold ? "#ffae18" : right ? "#008aff" : "#ff143f";
  const core = gold ? "#fff6ac" : right ? "#87faff" : "#ffb09b";
  const beat = (time * bonusTracks.driveBonus.bpm) / 60;
  const power = scene.stops >= (right ? 2 : 1) ? 1 : 0.6;
  c.save();
  if (right) {
    c.translate(960, 0);
    c.scale(-1, 1);
  }
  c.globalCompositeOperation = "lighter";
  c.globalAlpha = power;
  glow(c, 16, 230, 350, color + "aa");
  glow(c, 166, 465, 255, color + "cc");
  // Fans of moving spotlights above the audience.
  for (let i = 0; i < 5; i++) {
    const x = 46 + i * 52;
    const target = x - 240 + 94 * i + 55 * Math.sin(time * 1.7 + i);
    beam(c, x, 458, target, -20, 23, color + "25");
    beam(c, x, 458, target, -20, 4, color + "aa");
    beam(c, x, 458, target, -20, 1.4, core);
    glow(c, x, 458, 45, core);
  }
  if (!gold) {
    for (let i = 0; i < 16; i++) {
      const height =
        3 +
        Math.floor(
          (10 +
            7 * Math.sin(i * 0.81 + beat * 2.2) +
            5 * Math.cos(beat * 2 * Math.PI)) *
            (1 - i / 20),
        );
      for (let j = 0; j < height; j++) {
        c.fillStyle = j === height - 1 ? core : color + "a0";
        c.fillRect(i * 11, 416 - j * 10, 8, 7);
      }
    }
  }
  c.restore();
}

function rays(c: Brush, travel: number, scene: Lighting) {
  c.save();
  c.translate(480, 270);
  c.globalCompositeOperation = "lighter";
  const gold = scene.finish;
  const count = gold || scene.last ? 210 : 125;
  for (let i = 0; i < count; i++) {
    const angle = fraction(i) * Math.PI * 2;
    const progress =
      (fraction(i + 300) + travel * (0.45 + fraction(i + 610))) % 1;
    const x = Math.cos(angle) * 530,
      y = Math.sin(angle) * 330;
    const color = gold ? "#ffb320" : x < 0 ? "#ff174b" : "#079aff";
    const start = 0.24 + progress * 0.88;
    const end = start + progress * (i % 4 === 0 ? 0.39 : 0.11);
    c.globalAlpha = progress * 0.78;
    beam(c, x * start, y * start, x * end, y * end, i % 4 === 0 ? 7 : 2, color);
    if (i % 3 === 0)
      beam(c, x * start, y * start, x * end, y * end, 1.2, "#fffde2");
  }
  c.restore();
}

function confetti(c: Brush, time: number) {
  for (let i = 0; i < 110; i++) {
    const turn = time * 3 + i;
    const x = fraction(i + 170) * 960 + Math.sin(turn * 0.55) * 30;
    const y =
      ((fraction(i + 310) * 580 + time * (36 + fraction(i) * 72)) % 580) - 20;
    if (Math.abs(x - 480) < 370 && Math.abs(y - 270) < 144) continue;
    c.save();
    c.translate(x, y);
    c.rotate(turn * 0.7);
    c.fillStyle = ["#ffd647", "#fff9bc", "#ed8714"][i % 3];
    c.fillRect(-5, -3, 10, 7 * Math.cos(turn));
    if (i % 7 === 0) {
      glow(c, 0, 0, 22, "#ffc138bb");
      c.fillStyle = "#fffad4";
      c.fillRect(-13, 0, 26, 1);
      c.fillRect(0, -9, 1, 18);
    }
    c.restore();
  }
}

export function paintDrive(
  c: Brush,
  scene: Lighting,
  time: number,
  travel: number,
  age: number,
) {
  const { finish, stops, gain } = scene;
  c.fillStyle = finish ? "#130802" : "#030520";
  c.fillRect(0, 0, 960, 540);
  stageSide(c, false, time, scene);
  stageSide(c, true, time, scene);
  rays(c, travel, scene);
  c.save();
  c.translate(480, 270);
  c.scale(2, 1);
  glow(c, 0, 0, 265, finish ? "#050100ff" : "#010417ff");
  c.restore();
  audience(c, time, finish);
  if (finish) confetti(c, time);
  if (stops !== 3 || age >= 0.75) return;
  const p = age / 0.75;
  c.save();
  c.globalAlpha = 1 - p;
  glow(c, 480, 270, 520, finish || gain >= 500 ? "#ffcf48" : "#bcecff");
  // Sparks travel out from the impact, leaving the digits clear as they settle.
  const sparks = finish || gain >= 500 ? 96 : gain >= 200 ? 64 : 28;
  for (let i = 0; i < sparks; i++) {
    const angle = fraction(i) * 2 * Math.PI;
    const radius = (0.3 + fraction(i + 42)) * (1 - (1 - p) ** 3);
    const x = 520 * radius * Math.cos(angle);
    const y = 300 * radius * Math.sin(angle);
    beam(
      c,
      480 + x,
      270 + y,
      480 + x * 1.08,
      270 + y * 1.08,
      3,
      finish || gain >= 500 ? "#fff5ad" : x < 0 ? "#ff9c72" : "#8bfaff",
    );
  }
  if (!finish && gain >= 200) {
    for (const side of [-1, 1]) {
      let x = 480,
        y = 270;
      for (let i = 1; i <= 18; i++) {
        const nx = 480 + side * i * 28,
          ny = 270 + (fraction(i + Math.floor(age * 18)) - 0.5) * 190;
        beam(c, x, y, nx, ny, 12, side < 0 ? "#ff2456" : "#098fff");
        beam(c, x, y, nx, ny, 4, "#ffffff");
        x = nx;
        y = ny;
      }
    }
  }
  if (finish || gain >= 500) {
    c.lineWidth = 14 * (1 - p);
    c.strokeStyle = finish ? "#fff5a1" : `hsl(${p * 360} 100% 72%)`;
    c.beginPath();
    c.ellipse(480, 270, 660 * p, 400 * p, 0, 0, 2 * Math.PI);
    c.stroke();
  }
  c.restore();
}
