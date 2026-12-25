// The speaker ring. All lengths are in cqw from its centre.
import { band, burn, fireBox, rim } from "./fire.ts";
import { clamp, dot, fraction, glow, tau, trait } from "./light.ts";
import { type Sweep, sweepAt } from "./sweep.ts";

interface Look {
  /** The dark start, the body and the bright tip of the light. */
  low: string;
  main: string;
  high: string;
  spark: string;
  metal: readonly [edge: string, body: string, shade: string];
  haze: number;
  /** How far the points have been sped up. */
  rank: 0 | 1 | 2;
}
export const looks = {
  blue: {
    low: "#0b2f9c",
    main: "#1f7dff",
    high: "#bfe6ff",
    spark: "#7cc4ff",
    metal: ["#cfe3ff", "#7fa9e8", "#1a2a55"],
    haze: 0.55,
    rank: 0,
  },
  flame: {
    low: "#7d0010",
    main: "#ff2a17",
    high: "#ffd08a",
    spark: "#ff7a26",
    metal: ["#ffb59a", "#d8584a", "#3c0a12"],
    haze: 0.8,
    rank: 1,
  },
  gold: {
    low: "#9a4b00",
    main: "#ffb914",
    high: "#fffbe0",
    spark: "#ffe07a",
    metal: ["#fff0b8", "#e0a83a", "#4a2a06"],
    haze: 0.95,
    rank: 2,
  },
} satisfies Record<string, Look>;
export type LookName = keyof typeof looks;

export interface Picture {
  look: LookName;
  /** Percent of the turn that is filled. */
  value: number;
  full: boolean;
  /** Chests opened so far. */
  opened: number;
  /** Seconds for the flames and sparks, and beats of the music. */
  clock: number;
  beat: number;
  run?: { sweep: Sweep; age: number; force: number };
}

type Canvas = CanvasRenderingContext2D;
const top = -Math.PI / 2;
const width = 1.5;
const decay = (age: number, span: number) =>
  age >= 0 ? Math.exp(-age / span) : 0;
const settle = (x: number) => 1 - (1 - x) ** 3;
const on = (angle: number, radius: number, lift = 0) =>
  [Math.cos(angle) * radius, Math.sin(angle) * radius - lift] as const;

function arc(
  c: Canvas,
  radius: number,
  thick: number,
  style: string | CanvasGradient,
  end = top + tau,
) {
  c.strokeStyle = style;
  c.lineWidth = thick;
  c.beginPath();
  c.arc(0, 0, radius, top, end);
  c.stroke();
}
function flames(
  c: Canvas,
  kind: Parameters<typeof burn>[0],
  clock: number,
  how: Parameters<typeof burn>[2],
) {
  const image = burn(kind, clock, how);
  if (image)
    c.drawImage(image, fireBox.x, fireBox.y, fireBox.size, fireBox.size);
}

/** Grains that burst out of the ring as a turn is complete. */
function burst(c: Canvas, { high, spark, rank }: Look, age: number) {
  const u = age / 440;
  if (u < 0 || u >= 1) return;
  glow(c, [0, 0], rim * (1.4 + 1.5 * u), high, 0.85 * (1 - u) ** 2);
  for (let i = 0; i < 28; i++) {
    const angle = (i / 28) * tau + trait(i + 3) * 0.3;
    const radius = band + (2 + 8 * trait(i * 3 + 1)) * settle(u);
    const color = trait(i + 9) > 0.45 ? high : spark;
    const place = on(angle, radius, rank ? 2.4 * u * u : 0);
    glow(c, place, 1.15 * (1 - u) + 0.2, color, 1 - u);
  }
}
/** The new light spreads as the points speed up. */
export function paintRise(c: Canvas, name: LookName, age: number) {
  const u = age / 520;
  if (u < 0 || u >= 1) return;
  const { high, main, spark } = looks[name];
  glow(c, [0, 0], rim * (1.6 + 2.2 * u), high, 0.95 * (1 - u) ** 2);
  glow(c, [0, 0], rim * (2 + 2.4 * u), main, 0.8 * (1 - u));
  for (let i = 0; i < 34; i++) {
    const angle = (i / 34) * tau + trait(i) * 0.2;
    const radius = band + (3 + 11 * trait(i * 5 + 2)) * settle(u);
    const color = trait(i + 3) > 0.4 ? high : spark;
    glow(c, on(angle, radius, 2.5 * u * u), 1.5 * (1 - u) + 0.25, color, 1 - u);
  }
}

function paintBody(c: Canvas, look: Look, kick: number, swell: number) {
  const { metal, low, main, rank } = look;
  dot(c, [0, 0], rim + 0.15, "#07050f");
  // The metal takes the colour too, so it shows before any points are in.
  const edge = c.createLinearGradient(-rim, -rim, rim, rim);
  edge.addColorStop(0, metal[0]);
  edge.addColorStop(0.35, metal[1]);
  edge.addColorStop(0.62, metal[2]);
  edge.addColorStop(1, metal[1]);
  dot(c, [0, 0], rim - 0.1, edge);
  dot(c, [0, 0], rim - 0.42, "#0b0916");
  arc(c, band, width, "#1b1730");
  c.save();
  c.globalAlpha *= (rank ? 0.34 : 0.16) + 0.1 * kick;
  arc(c, band, width, low);
  c.restore();
  const cone = c.createRadialGradient(0, 0, 0.3, 0, 0, rim - 2.1);
  cone.addColorStop(0, "#3a3f5a");
  cone.addColorStop(clamp(0.45 + 0.1 * swell, 0, 0.9), "#1b1d30");
  cone.addColorStop(0.9, "#0c0c18");
  cone.addColorStop(1, metal[2]);
  dot(c, [0, 0], rim - 2.12, cone);
  glow(c, [0, 0], rim - 1.9, main, 0.1 + 0.12 * rank + 0.12 * kick);
}

// Polished gold: three bright strips that travel round the ring.
const polish = [
  [0, "#a85500"],
  [0.08, "#e8960a"],
  [0.15, "#ffc62a"],
  [0.19, "#fff0a0"],
  [0.205, "#fffdf0"],
  [0.22, "#ffe777"],
  [0.27, "#f0a010"],
  [1 / 3, "#a85500"],
] as const;
function paintBand(
  c: Canvas,
  { low, main, high, rank }: Look,
  clock: number,
  value: number,
  { radius = band, thick = width, alpha = 1 } = {},
) {
  if (value <= 0.2 || alpha <= 0) return;
  const end = top + (tau * value) / 100;
  const tip = clamp(value / 100, 0.01, 0.999);
  c.save();
  c.globalAlpha *= alpha;
  const light = c.createConicGradient(
    rank === 2 ? top + clock * 1.43 : top,
    0,
    0,
  );
  if (rank === 2) {
    for (let third = 0; third < 3; third++)
      for (const [at, color] of polish)
        light.addColorStop(clamp(third / 3 + at), color);
  } else {
    light.addColorStop(0, low);
    light.addColorStop(tip * 0.3, main);
    light.addColorStop(tip * 0.78, main);
    light.addColorStop(tip, high);
    light.addColorStop(1, high);
  }
  arc(c, radius, thick, light, end);
  const shine = rank === 1 ? "#ffffff50" : "#ffffffa0";
  arc(c, radius + thick * 0.32, thick * 0.13, shine, end);
  arc(c, radius - thick * 0.4, thick * 0.16, "#00000038", end);
  for (let i = 0; i < 14; i++) {
    const angle = top + ((end - top) * (i + 0.5)) / 14;
    const color = rank === 2 ? "#ff9a10" : main;
    glow(c, on(angle, radius), 1.5 * thick, color, rank === 2 ? 0.2 : 0.34);
  }
  c.restore();
}
/** Grains of gold that twinkle, each time in another place. */
function twinkle(c: Canvas, clock: number, value: number) {
  for (let i = 0; i < 16; i++) {
    const lap = clock * (0.9 + 0.7 * trait(i)) + trait(i + 20);
    const n = Math.floor(lap);
    const at = trait(i * 7 + n * 13);
    if (at * 100 > value) continue;
    const shine = Math.sin(Math.PI * fraction(lap)) ** 5;
    const place = on(top + at * tau, band + (trait(i + n * 3) - 0.5) * 1.3);
    glow(c, place, 1.9 * shine + 0.1, "#fff8d0", shine);
    dot(c, place, 0.3 * shine, "#ffffff", shine);
  }
}
/** Sparks and grains of gold that rise from the filled part. */
function rise(c: Canvas, look: Look, clock: number, value: number) {
  const red = look.rank === 1;
  for (let i = 0; i < 14; i++) {
    const lap = clock * (red ? 0.8 : 0.45) * (0.7 + 0.6 * trait(i));
    const n = Math.floor(lap + trait(i + 60));
    const u = fraction(lap + trait(i + 60));
    const at = trait(i * 11 + n * 7);
    if (at * 100 > Math.max(value, 6)) continue;
    const [x, y] = on(top + at * tau, band + 0.5);
    const lift = (red ? 6.2 : 4.6) * u * (0.6 + 0.6 * trait(i + n));
    const place = [x + Math.sin(clock * 3 + i) * 0.5 * u, y - lift] as const;
    const alpha = 0.95 * Math.sin(Math.PI * Math.min(1, u * 1.15));
    const color = trait(i + n * 5) > 0.5 ? look.spark : look.high;
    glow(c, place, (red ? 0.72 : 0.85) * (1 - 0.5 * u), color, alpha);
    dot(c, place, 0.13, look.high, alpha);
  }
}
/** Grains that the running tip leaves behind. */
function trail(
  c: Canvas,
  { high, spark }: Look,
  { sweep, age }: NonNullable<Picture["run"]>,
) {
  for (let born = 0, i = 0; born < sweep.span; born += 26, i++) {
    const u = (age - born) / 330;
    if (u < 0 || u > 1) continue;
    const angle = top + (tau * sweepAt(sweep, born).value) / 100 - 0.25 * u;
    const place = on(angle, band + (0.6 + 3.2 * trait(i)) * u);
    const color = trait(i + 4) > 0.4 ? high : spark;
    glow(c, place, 1.1 * (1 - u) + 0.25, color, 1 - u);
    dot(c, place, 0.14, "#ffffff", 1 - u);
  }
}
/** One lamp for each chest. The red and gold ones are special. */
function paintLamps(c: Canvas, { opened, full, run }: Picture) {
  const turns = run?.sweep.turns ?? [];
  const before = opened - turns.filter((at) => run && run.age >= at).length;
  for (let i = 0; i < 10; i++) {
    const place = [-7.4 - (9 - i) * 1.62, 4.7] as const;
    const lit = full || i < opened;
    const color =
      i === 9 ? "#ffd24a" : i === 1 || i === 5 ? "#ff5a55" : "#dbe9ff";
    const at = turns[i - before];
    const flash = lit && run && at !== undefined ? decay(run.age - at, 220) : 0;
    dot(c, place, 0.62 + 0.3 * flash, "#0a0718");
    const dark = i === opened ? "#8f8ab5" : "#4b4670";
    dot(c, place, 0.42 + 0.3 * flash, lit ? color : dark);
    if (lit) glow(c, place, 1.25 + 2.2 * flash, color, 0.6);
  }
}

export function paintGauge(c: Canvas, picture: Picture) {
  const { clock, value, full, run } = picture;
  const look: Look = looks[picture.look];
  const { rank, main, high } = look;
  const phase = fraction(picture.beat);
  const kick = Math.exp(-5 * phase);
  const hit = run ? decay(run.age, 150) * run.force : 0;
  const since = run ? run.sweep.turns.map((at) => run.age - at) : [];
  const pop = Math.max(0, ...since.map((age) => decay(age, 190)));
  const swell = kick * (0.4 + 0.2 * rank) + 0.5 * hit + 0.8 * pop;
  // The fire flares up while the points run in.
  const rush = run
    ? Math.min(clamp(run.age / 80), run.age < run.sweep.span ? 1 : 0) +
      decay(run.age - run.sweep.span, 160)
    : 0;
  const strength = 1.02 + 0.08 * kick + 0.3 * rush + 0.45 * pop;

  for (const at of [phase, fraction(phase + 0.5)]) {
    c.save();
    c.globalAlpha *= (1 - at) * (0.14 + 0.1 * rank);
    arc(c, rim + at * 1.5, 1.2 * (1 - at) + 0.2, main);
    c.restore();
  }
  const haze = look.haze + 0.16 * kick + 0.5 * pop;
  glow(c, [0, 0], rim * (1.75 + 0.7 * pop), main, haze);
  if (rank === 2) {
    const breath = Math.sin(clock * 3.1);
    const wide = rim * (2.3 + 0.12 * breath);
    glow(c, [0, 0], wide, "#ff9d1e", 0.42 + 0.1 * breath);
  }
  // Behind the digits, which stand to the left.
  if (rank && !full) glow(c, [-13.8, 1], 9, main, 0.3 + 0.08 * kick, 4.6);
  for (const age of since) burst(c, look, age);

  c.save();
  const scale = 1 + 0.05 * hit + 0.07 * pop;
  c.scale(scale, scale);
  if (rank === 1) flames(c, "wrap", clock + 7, { strength: strength * 0.74 });
  if (rank === 2) flames(c, "aura", clock, { strength: strength * 0.98 });
  paintBody(c, look, kick, swell);
  const last = since.findLast((age) => age >= 0);
  if (last !== undefined && last < 260 && !full) {
    // The turn that was just completed spreads and fades.
    const u = last / 260;
    paintBand(c, look, clock, 100, {
      radius: band + 0.9 * u,
      thick: width * (1 - 0.5 * u),
      alpha: 0.75 * (1 - u),
    });
  }
  paintBand(c, look, clock, value);
  if (value > 0.2) {
    const end = top + (tau * value) / 100;
    if (!rank)
      for (let i = 0; i < 3; i++) {
        const angle = top + fraction(i / 3 + clock * 0.16) * (end - top);
        glow(c, on(angle, band), 1.35, high, 0.85);
      }
    if (rank === 1) flames(c, "blaze", clock, { value, strength, tip: !full });
    if (rank === 2) twinkle(c, clock, value);
    if (!full) {
      const tip = on(end, band);
      glow(c, tip, 2.5 + kick + 1.6 * Math.min(1, rush), high, 0.9);
      const white = rank === 1 ? "#fff6d6" : "#ffffff";
      dot(c, tip, 0.66 + 0.18 * Math.min(1, rush), white);
    }
  }
  c.strokeStyle = rank ? "#0c040a80" : "#07050fc8";
  for (let i = 0; i < 20; i++) {
    const angle = (tau * i) / 20;
    c.lineWidth = i % 2 ? 0.1 : 0.2;
    c.beginPath();
    c.moveTo(...on(angle, band - width / 2));
    c.lineTo(...on(angle, band + width / 2));
    c.stroke();
  }
  if (full) glow(c, [0, 0], 5, "#ffb52e", 0.6);
  if (rank) rise(c, look, clock, value);
  c.restore();
  if (run) trail(c, look, run);
  paintLamps(c, picture);
}
