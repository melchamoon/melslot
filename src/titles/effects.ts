import {
  clamp,
  easeIn,
  fullTurn,
  mix,
  rgb,
  scatter,
  span,
  type Vec3,
} from "./math.ts";
import type {
  Aura,
  Letter,
  Metal,
  SpriteKind,
  Stage,
  Finish,
} from "./stage.ts";

type Range = readonly [number, number];
const between = ([low, high]: Range, k: number) => mix(low, high, k);
const pick = <T>(list: readonly T[], k: number) =>
  list[Math.floor(k * list.length)];
/** Distance covered while the air slows a spark down. */
const drag = (seconds: number, k: number) => (1 - Math.exp(-k * seconds)) / k;

type Burst = {
  seed: number;
  count: number;
  x?: number;
  y?: number;
  /** Size of the area the sparks start from. */
  box?: Range;
  speed: Range;
  life: Range;
  size?: Range;
  colors?: readonly string[];
  kind?: SpriteKind;
  /** Middle and width of the angles they leave at. */
  angle?: number;
  fan?: number;
  gravity?: number;
  stretch?: number;
  twinkle?: boolean;
};
/** Sparks thrown out by a blow. */
export function burst(stage: Stage, t: number, at: number, look: Burst) {
  const since = t - at;
  if (since < 0) return;
  const { seed, count, x = 0, y = 0, box = [0, 0], speed, life } = look;
  const { size = [0.05, 0.13], kind = "streak", stretch = 1 } = look;
  const { angle = 0, fan = fullTurn, gravity = -7, twinkle } = look;
  const tones = (look.colors ?? ["#fff3b0", "#ffc23a", "#ff8a1a"]).map(rgb);
  const slowing = 2.6;
  const flown = drag(since, slowing);
  for (let i = 0; i < count; i++) {
    const chance = (k: number) => scatter(seed, i, k);
    const lasts = between(life, chance(1));
    if (since > lasts) continue;
    const age = since / lasts;
    const way = angle + (chance(2) - 0.5) * fan;
    const pace = between(speed, chance(3) ** 1.4);
    const [vx, vy] = [Math.cos(way) * pace * stretch, Math.sin(way) * pace];
    const left = Math.exp(-slowing * since);
    const [nowX, nowY] = [vx * left, vy * left + gravity * since];
    const flicker = twinkle
      ? 0.55 + 0.45 * Math.sin(t * (18 + 20 * chance(9)) + i)
      : 1;
    stage.sprite({
      kind,
      x: x + (chance(7) - 0.5) * box[0] + vx * flown,
      y:
        y +
        (chance(8) - 0.5) * box[1] +
        vy * flown +
        (gravity * since ** 2) / 2,
      z: (chance(4) - 0.35) * 1.05 * flown * pace,
      size: between(size, chance(5)) * (1 - age * 0.5),
      color: pick(tones, chance(6)),
      alpha: (1 - age * age) * flicker,
      ...(kind === "streak"
        ? {
            roll: Math.atan2(nowY, nowX),
            wide: 1.4 + Math.hypot(nowX, nowY) * 0.45,
          }
        : {
            roll: chance(10) * fullTurn + since * (chance(11) - 0.5) * 8,
            detail: chance(13),
          }),
    });
  }
}

type Confetti = {
  seed: number;
  count: number;
  y?: number;
  box?: Range;
  speed: Range;
  /** The middle of the angles it is thrown at. Straight down by default. */
  angle?: number;
  fan: number;
  fall: number;
  lasts?: number;
  size: Range;
  colors: readonly string[];
  /** How far in front of and behind the letters it falls. */
  depth: number;
  /** When the title is gone. */
  until: number;
};
/** Paper thrown into the air, turning over as it falls. */
export function confetti(stage: Stage, t: number, at: number, look: Confetti) {
  const since = t - at;
  if (since < 0) return;
  const { seed, count, y = 0, box = [0, 0], speed, fan, fall, size } = look;
  const { angle = -Math.PI / 2, lasts = 2.6, depth, until } = look;
  const tones = look.colors.map(rgb);
  const flown = drag(since, 2.2);
  const floating = Math.max(0, since - 0.25);
  const alpha =
    (1 - span(since, lasts * 0.7, lasts)) *
    (1 - span(t, until - 0.16, until - 0.01));
  for (let i = 0; i < count; i++) {
    const chance = (k: number) => scatter(seed, i, k);
    const way = angle + (chance(1) - 0.5) * fan;
    const thrown = between(speed, chance(2)) * flown;
    const phase = chance(4) * fullTurn;
    const sway = Math.sin(floating * (2 + chance(3) * 3) + phase) * 0.35;
    const sinking = fall * (0.7 + 0.6 * chance(7)) * floating;
    const flip = Math.cos(since * (6 + 9 * chance(9)) + phase);
    stage.sprite({
      kind: "paper",
      x:
        (chance(5) - 0.5) * box[0] +
        Math.cos(way) * thrown +
        sway * Math.min(1, floating * 2),
      y:
        y +
        (chance(6) - 0.5) * box[1] +
        Math.sin(way) * thrown -
        sinking * Math.min(1, floating * 1.6),
      z: (chance(8) - 0.35) * depth * 2,
      size: between(size, chance(10)),
      color: pick(tones, chance(11)),
      alpha,
      roll: phase + since * (chance(12) - 0.5) * 6,
      wide: 1.6,
      high: Math.max(0.12, Math.abs(flip)),
      shade: 0.62 + 0.55 * Math.abs(flip),
      detail: flip,
    });
  }
}

type Gathering = {
  y: number;
  count: number;
  from: number;
  to: number;
  radius: Range;
  colors: readonly string[];
};
/** Light drawn in to one point, faster and faster. */
export function gather(stage: Stage, t: number, look: Gathering) {
  const { y, count, from, to, radius } = look;
  if (t < from || t > to) return;
  const tones = look.colors.map(rgb);
  for (let i = 0; i < count; i++) {
    const chance = (k: number) => scatter(9, i, k);
    const lasts = mix(0.32, 0.6, chance(1));
    const start = mix(from, to - lasts, chance(2) ** 0.7);
    const age = (t - start) / lasts;
    if (age < 0 || age > 1) continue;
    const spiral = (u: number) => {
      const r = between(radius, chance(4)) * (1 - easeIn(u) * 0.985);
      const angle = chance(3) * fullTurn + 1.2 * u * u;
      return [Math.cos(angle) * r, Math.sin(angle) * r * 0.7];
    };
    const [x, up] = spiral(age);
    const [nextX, nextUp] = spiral(clamp(age + 0.03));
    const [dx, dy] = [nextX - x, nextUp - up];
    stage.sprite({
      kind: "streak",
      x,
      y: y + up,
      z: 0,
      size: mix(0.05, 0.12, chance(5)),
      color: tones[i % tones.length],
      alpha: Math.min(1, age * 4),
      roll: Math.atan2(dy, dx),
      wide: 1.2 + Math.hypot(dx, dy) / 0.3,
    });
  }
}

/** Glints on the corners of the letters: place, moment and size. */
export function glints(
  stage: Stage,
  t: number,
  list: readonly (readonly [x: number, y: number, at: number, size: number])[],
) {
  const color = rgb("#fff6d8");
  for (const [x, y, at, size] of list) {
    const age = (t - at) / 0.34;
    if (age < 0 || age > 1) continue;
    const alpha = Math.sin(Math.PI * age ** 0.6);
    const glint = { x, y, z: 0.6, color, size: size * alpha, alpha };
    stage.sprite({ ...glint, kind: "star", roll: 0.15 + age * 0.5 });
    stage.sprite({
      ...glint,
      kind: "dot",
      size: glint.size / 2,
      alpha: alpha * 0.6,
    });
  }
}

type Dust = {
  seed: number;
  count: number;
  x?: number;
  y: number;
  width: number;
  color: Vec3;
  alpha: number;
  lasts: number;
};
/** Dust blown out to both sides along the ground by a landing. */
export function puff(stage: Stage, t: number, at: number, look: Dust) {
  const { seed, count, x = 0, y, width, color, alpha, lasts } = look;
  const since = t - at;
  if (since < 0 || since > lasts) return;
  const blown = 1 - Math.exp(-5 * since);
  for (let i = 0; i < count; i++) {
    const chance = (k: number) => scatter(seed, i, k);
    const side = (chance(1) - 0.5) * 2;
    stage.sprite({
      kind: "smoke",
      x: x + side * width * (0.75 + 0.45 * blown),
      y: y + 0.7 * blown * chance(2) + 0.1 * chance(3),
      z: 0.2,
      size: (0.5 + 0.9 * chance(4)) * (0.6 + blown),
      color,
      alpha: alpha * (1 - since / lasts) * Math.min(1, since * 20),
      roll: chance(5) * fullTurn,
    });
  }
}

/** Points of light that keep rising from below the LCD. */
export function rising(
  stage: Stage,
  t: number,
  at: number,
  { count, color }: { count: number; color: Vec3 },
) {
  const since = t - at;
  if (since < 0) return;
  for (let i = 0; i < count; i++) {
    const chance = (k: number) => scatter(3, i, k);
    const risen = (since / (1 + chance(1)) + chance(2)) % 1;
    stage.sprite({
      kind: "dot",
      x: -8 + 16 * chance(3),
      y: -4.6 + 5 * risen,
      z: 0.6,
      size: 0.05 + 0.04 * chance(4),
      color,
      alpha: (1 - risen) * 0.9 * span(since, 0, 0.3),
    });
  }
}

type Lit = Finish & {
  shadow: Pick<Aura, "color" | "alpha"> & { spread?: Range };
  halo?: Pick<Aura, "color" | "alpha"> & { spread?: Range };
  /** Whether other metal lies all over a letter, which then casts only light. */
  covered?: (letter: Letter, i: number) => boolean;
};
/** Letters with the shadow they cast and the light they give off. */
export function solid(
  stage: Stage,
  line: readonly Letter[],
  metal: Metal,
  { shadow, halo, covered, ...look }: Lit,
) {
  const { motion, group, skew, alpha = 1 } = look;
  const place = { group, skew };
  stage.shadow(line, {
    ...place,
    spread: [0.06, 0.16],
    ...shadow,
    alpha: (shadow.alpha ?? 1) * alpha,
    motion(letter, i) {
      const pose = motion ? motion(letter, i) : {};
      return (
        pose && { ...pose, x: (pose.x ?? 0) + 0.05, y: (pose.y ?? 0) - 0.09 }
      );
    },
  });
  if (halo)
    stage.halo(line, {
      ...place,
      motion,
      spread: [0.06, 0.14],
      ...halo,
      alpha: (halo.alpha ?? 1) * alpha,
    });
  stage.letters(line, metal, {
    ...look,
    motion: (letter, i) =>
      covered?.(letter, i) ? undefined : motion ? motion(letter, i) : {},
  });
}
